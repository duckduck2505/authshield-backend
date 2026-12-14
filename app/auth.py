import base64
import secrets
from ipaddress import ip_address
from datetime import timedelta
from uuid import uuid4
import pyotp
from cryptography.hazmat.primitives.serialization import load_pem_public_key
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.exceptions import InvalidSignature
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from . import models as m
from .config import settings
from .db import get_db, now, aware
from .security import (
    current,
    require,
    Actor,
    canonical,
    digest,
    encrypt,
    decrypt,
    hash_password,
    verify_password,
    active_roles,
    rotate,
    audit,
    public,
    get_record,
)

router = APIRouter(prefix="/api/auth", tags=["PH1 Authentication"])


def remote_ip(request):
    try:
        return str(ip_address(request.client.host)) if request.client else "0.0.0.0"
    except ValueError:
        return "0.0.0.0"


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(Input):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)
    otp_code: str | None = Field(None, pattern=r"^\d{6}$")


class Refresh(Input):
    refresh_token: str = Field(min_length=32, max_length=256)


class Switch(Input):
    target_workspace: str = Field(pattern="^(ADMIN|BOARD|TEACHER|STUDENT)$")
    username: str | None = Field(None, max_length=64)


class Code(Input):
    code: str = Field(pattern=r"^\d{6}$")


class Password(Input):
    old_password: str
    new_password: str = Field(min_length=12, max_length=128)


class Challenge(Input):
    action_context: str = Field(min_length=1, max_length=64)
    payload_digest_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")


class Signature(Input):
    challenge_id: str
    signature: str = Field(max_length=1024)


def tokens(session, refresh):
    return {
        "access_token": rotate(session),
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": settings().access_minutes * 60,
        "active_scope": session.active_scope,
        "acr": session.current_acr,
        "roles": session.granted_roles_json,
    }


def session_view(db, user, session):
    teacher = db.scalar(
        select(m.TeacherProfiles).where(m.TeacherProfiles.user_id == user.id)
    )
    student = db.scalar(
        select(m.StudentProfiles).where(m.StudentProfiles.user_id == user.id)
    )
    assigned = []
    homeroom = None
    if teacher:
        assigned = list(
            db.scalars(
                select(m.Classes.class_code)
                .join(
                    m.TeachingAssignments,
                    m.TeachingAssignments.class_id == m.Classes.id,
                )
                .where(
                    m.TeachingAssignments.teacher_id == teacher.id,
                    m.TeachingAssignments.approval_status == "APPROVED",
                )
                .distinct()
            )
        )
        homeroom = db.scalar(
            select(m.Classes.class_code)
            .where(m.Classes.homeroom_teacher_id == teacher.id)
            .order_by(m.Classes.class_code)
            .limit(1)
        )
    elif student:
        assigned = list(
            db.scalars(
                select(m.Classes.class_code)
                .join(m.ClassEnrollments, m.ClassEnrollments.class_id == m.Classes.id)
                .where(
                    m.ClassEnrollments.student_id == student.id,
                    m.ClassEnrollments.status == "ACTIVE",
                )
            )
        )
    acr = session.current_acr
    if acr == "S3" and aware(session.step_up_s3_expires_at) <= now():
        acr = "S2"
    return {
        "user_id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": teacher.full_name
        if teacher
        else student.full_name
        if student
        else user.username,
        "phone_number": user.phone_number,
        "vneid_identifier": "",
        "roles": session.granted_roles_json,
        "active_scope": session.active_scope,
        "current_acr": acr,
        "acr": acr,
        "assigned_classes": assigned,
        "homeroom_class": homeroom,
        "teacher_type": teacher.teacher_type if teacher else None,
        "contract_end_date": teacher.contract_end_date if teacher else None,
        "can_view_internal_council_docs": bool(
            teacher and teacher.can_view_internal_council_docs
        ),
        "must_change_password": user.must_change_password,
        "account_status": user.account_status,
        "mfa_required": session.active_scope != "STUDENT" and acr == "S1",
        "mfa_enrolled": bool(user.totp_secret_enc),
        "s3_enrolled": bool(user.fido2_public_key),
    }


def check_otp(db, user_id, state, secret, code):
    if not state or not secret:
        raise HTTPException(401, "MFA enrollment required")
    if state.totp_locked_until and aware(state.totp_locked_until) > now():
        raise HTTPException(423, "OTP temporarily locked")
    counter = int(now().timestamp()) // 30
    if counter <= state.last_totp_counter or not pyotp.TOTP(secret).verify(
        code, valid_window=0
    ):
        state.totp_failures += 1
        if state.totp_failures >= 5:
            state.totp_locked_until = now() + timedelta(minutes=5)
            state.totp_failures = 0
            audit(db, None, "OTP_LOCKED", "users", user_id)
        db.commit()
        raise HTTPException(401, "Invalid or replayed OTP")
    state.last_totp_counter = counter
    state.totp_failures = 0
    state.totp_locked_until = None


@router.post("/login")
def login(body: Login, request: Request, db=Depends(get_db, scope="function")):
    user = db.scalar(
        select(m.Users).where(m.Users.username == body.username).with_for_update()
    )
    if user and user.locked_until and aware(user.locked_until) > now():
        raise HTTPException(423, "Account temporarily locked")
    # Verify a real Argon2 hash even for unknown usernames to reduce enumeration timing.
    valid = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        if user:
            user.failed_login_count += 1
            if user.failed_login_count >= 5:
                user.locked_until = now() + timedelta(
                    minutes=min(60, 2 ** min(user.failed_login_count - 5, 6))
                )
            audit(db, None, "LOGIN_FAILED", "users", user.id)
            db.commit()
        raise HTTPException(401, "Invalid credentials")
    if user.account_status != "ACTIVE":
        raise HTTPException(423, "Account unavailable")
    roles = active_roles(db, user.id)
    if not roles:
        raise HTTPException(403, "No active role")
    primary = next((r for r in roles if r.is_primary_role), roles[0])
    refresh = secrets.token_urlsafe(48)
    session = m.AuthSessions(
        id=str(uuid4()),
        user_id=user.id,
        access_token_jti=str(uuid4()),
        refresh_token_hash=digest(refresh),
        granted_roles_json=[r.role_code for r in roles],
        active_scope=primary.role_code.removeprefix("ROLE_"),
        current_acr="S1",
        client_ip=remote_ip(request),
        user_agent=request.headers.get("user-agent", "")[:512],
        expires_at=now() + timedelta(days=settings().refresh_days),
        is_revoked=False,
    )
    if body.otp_code is not None:
        state = db.scalar(
            select(m.SecurityState)
            .where(m.SecurityState.user_id == user.id)
            .with_for_update()
        )
        check_otp(
            db,
            user.id,
            state,
            decrypt(user.totp_secret_enc) if user.totp_secret_enc else None,
            body.otp_code,
        )
        session.current_acr = "S2"
    db.add(session)
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now()
    db.flush()
    result = tokens(session, refresh)
    audit(db, Actor(user, session), "LOGIN", "auth_sessions", session.id)
    result.update(session_view(db, user, session))
    return result


DUMMY_HASH = hash_password(secrets.token_urlsafe(32))


@router.post("/refresh")
def refresh(body: Refresh, db=Depends(get_db, scope="function")):
    session = db.scalar(
        select(m.AuthSessions)
        .where(m.AuthSessions.refresh_token_hash == digest(body.refresh_token))
        .with_for_update()
    )
    if not session or session.is_revoked or aware(session.expires_at) <= now():
        raise HTTPException(401, "Invalid refresh token")
    user = get_record(db, m.Users, session.user_id)
    roles = active_roles(db, user.id)
    if user.account_status != "ACTIVE" or "ROLE_" + session.active_scope not in [
        r.role_code for r in roles
    ]:
        raise HTTPException(401, "Session no longer authorized")
    new_refresh = secrets.token_urlsafe(48)
    session.refresh_token_hash = digest(new_refresh)
    session.granted_roles_json = [r.role_code for r in roles]
    # Refresh cannot extend the five-minute signature assurance window.
    if session.current_acr == "S3" and aware(session.step_up_s3_expires_at) <= now():
        session.current_acr = "S2"
    return tokens(session, new_refresh) | session_view(db, user, session)


@router.get("/me")
def me(actor=Depends(current), db=Depends(get_db, scope="function")):
    return {
        "user": public(actor.user, ("vneid_identifier", "phone_number"))
    } | session_view(db, actor.user, actor.session)


@router.get("/sessions")
def sessions(
    actor=Depends(require("ADMIN", "BOARD", "TEACHER", "STUDENT")),
    db=Depends(get_db, scope="function"),
):
    rows = db.scalars(
        select(m.AuthSessions)
        .where(m.AuthSessions.user_id == actor.user.id)
        .order_by(m.AuthSessions.created_at.desc())
        .limit(100)
    )
    return {
        "items": [
            public(row, ("access_token_jti", "granted_roles_json"))
            | {"is_current": row.id == actor.session.id}
            for row in rows
        ]
    }


@router.delete("/sessions/{identity}", status_code=204)
def revoke_session(
    identity: str,
    actor=Depends(require("ADMIN", "BOARD", "TEACHER", "STUDENT")),
    db=Depends(get_db, scope="function"),
):
    row = db.scalar(
        select(m.AuthSessions)
        .where(m.AuthSessions.id == identity, m.AuthSessions.user_id == actor.user.id)
        .with_for_update()
    )
    if row is None:
        raise HTTPException(404, "Session not found")
    row.is_revoked = True
    audit(db, actor, "SESSION_REVOKED", "auth_sessions", row.id)


@router.get("/switch-logs")
def switch_logs(
    actor=Depends(require("ADMIN", "BOARD", "TEACHER", "STUDENT")),
    db=Depends(get_db, scope="function"),
):
    rows = db.scalars(
        select(m.WorkspaceSwitchLogs)
        .where(m.WorkspaceSwitchLogs.user_id == actor.user.id)
        .order_by(m.WorkspaceSwitchLogs.id.desc())
        .limit(100)
    )
    return {"items": [public(row, ("issued_context_token_jti",)) for row in rows]}


@router.post("/logout", status_code=204)
def logout(actor=Depends(current), db=Depends(get_db, scope="function")):
    actor.session.is_revoked = True
    audit(db, actor, "LOGOUT", "auth_sessions", actor.session.id)


@router.post("/password")
def change_password(
    body: Password, actor=Depends(current), db=Depends(get_db, scope="function")
):
    if actor.user.totp_secret_enc and actor.session.current_acr == "S1":
        raise HTTPException(403, "STEP_UP_REQUIRED:S2")
    if not verify_password(body.old_password, actor.user.password_hash):
        raise HTTPException(401, "Invalid current password")
    actor.user.password_hash = hash_password(body.new_password)
    actor.user.must_change_password = False
    for session in db.scalars(
        select(m.AuthSessions).where(m.AuthSessions.user_id == actor.user.id)
    ):
        session.is_revoked = True
    audit(db, actor, "PASSWORD_CHANGED", "users", actor.user.id)
    return {"message": "Password changed; sign in again"}


@router.post("/mfa/enroll")
def enroll(actor=Depends(current), db=Depends(get_db, scope="function")):
    if actor.user.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if actor.user.totp_secret_enc:
        raise HTTPException(
            409, "MFA already enrolled; offline identity-verified recovery required"
        )
    state = db.scalar(
        select(m.SecurityState)
        .where(m.SecurityState.user_id == actor.user.id)
        .with_for_update()
    )
    if not state:
        state = m.SecurityState(user_id=actor.user.id)
        db.add(state)
    secret = pyotp.random_base32()
    state.pending_totp_enc = encrypt(secret)
    return {
        "secret": secret,
        "otpauth_uri": pyotp.TOTP(secret).provisioning_uri(
            actor.user.username, issuer_name="AuthShield LMS"
        ),
    }


@router.post("/mfa/confirm")
def confirm(body: Code, actor=Depends(current), db=Depends(get_db, scope="function")):
    state = db.scalar(
        select(m.SecurityState)
        .where(m.SecurityState.user_id == actor.user.id)
        .with_for_update()
    )
    if actor.user.totp_secret_enc or not state or not state.pending_totp_enc:
        raise HTTPException(409, "No pending enrollment")
    secret = decrypt(state.pending_totp_enc)
    check_otp(db, actor.user.id, state, secret, body.code)
    actor.user.totp_secret_enc = state.pending_totp_enc
    state.pending_totp_enc = None
    actor.session.current_acr = "S2"
    audit(db, actor, "MFA_ENROLLED", "users", actor.user.id)
    return {"access_token": rotate(actor.session), "acr": "S2"}


@router.post("/step-up/s2")
def s2(body: Code, actor=Depends(current), db=Depends(get_db, scope="function")):
    state = db.scalar(
        select(m.SecurityState)
        .where(m.SecurityState.user_id == actor.user.id)
        .with_for_update()
    )
    check_otp(
        db,
        actor.user.id,
        state,
        decrypt(actor.user.totp_secret_enc) if actor.user.totp_secret_enc else None,
        body.code,
    )
    actor.session.current_acr = "S2"
    return {"access_token": rotate(actor.session), "acr": "S2"}


@router.post("/switch-context")
def switch(
    body: Switch,
    actor=Depends(require("ADMIN", "BOARD", "TEACHER", "STUDENT", acr="S1")),
    db=Depends(get_db, scope="function"),
):
    if body.username is not None and body.username != actor.user.username:
        raise HTTPException(403, "Session user mismatch")
    roles = active_roles(db, actor.user.id)
    if "ROLE_" + body.target_workspace not in [r.role_code for r in roles]:
        raise HTTPException(403, "Workspace not granted")
    if body.target_workspace != "STUDENT" and actor.session.current_acr == "S1":
        raise HTTPException(403, "STEP_UP_REQUIRED:S2")
    old = actor.scope
    actor.session.active_scope = body.target_workspace
    actor.session.granted_roles_json = [role.role_code for role in roles]
    if actor.session.current_acr == "S3":
        actor.session.current_acr = "S2"
        actor.session.step_up_s3_expires_at = None
    for item in db.scalars(
        select(m.StepUpChallenges).where(
            m.StepUpChallenges.session_id == actor.session.id,
            m.StepUpChallenges.status.in_(["VERIFIED", "PENDING"]),
        )
    ):
        item.status = "EXPIRED"
    token = rotate(actor.session)
    db.add(
        m.WorkspaceSwitchLogs(
            session_id=actor.session.id,
            user_id=actor.user.id,
            from_workspace=old,
            to_workspace=body.target_workspace,
            issued_context_token_jti=actor.session.access_token_jti,
        )
    )
    audit(
        db,
        actor,
        "SWITCH_CONTEXT",
        "auth_sessions",
        actor.session.id,
        {"from": old, "to": body.target_workspace},
        "UC-04",
    )
    return {"access_token": token} | session_view(db, actor.user, actor.session)


@router.post("/step-up/challenge")
def challenge(
    body: Challenge,
    actor=Depends(require("ADMIN", "BOARD", "TEACHER")),
    db=Depends(get_db, scope="function"),
):
    if not actor.user.fido2_public_key:
        raise HTTPException(409, "No signing key enrolled by operator")
    nonce = secrets.token_urlsafe(48)
    item = m.StepUpChallenges(
        id=str(uuid4()),
        session_id=actor.session.id,
        user_id=actor.user.id,
        target_acr="S3",
        method="ED25519_ADAPTER",
        action_context=body.action_context,
        payload_digest_sha256=body.payload_digest_sha256,
        otp_or_challenge_hash=digest(nonce),
        expires_at=now() + timedelta(minutes=2),
        status="PENDING",
    )
    db.add(item)
    return {
        "challenge_id": item.id,
        "nonce": nonce,
        "message": f"{item.id}:{nonce}:{body.action_context}:{body.payload_digest_sha256}",
    }


class SignedChallenge(Signature):
    nonce: str = Field(max_length=128)


@router.post("/step-up/s3")
def s3(
    body: SignedChallenge,
    actor=Depends(require("ADMIN", "BOARD", "TEACHER")),
    db=Depends(get_db, scope="function"),
):
    item = db.scalar(
        select(m.StepUpChallenges)
        .where(m.StepUpChallenges.id == body.challenge_id)
        .with_for_update()
    )
    if (
        not item
        or item.session_id != actor.session.id
        or item.status != "PENDING"
        or aware(item.expires_at) <= now()
        or digest(body.nonce) != item.otp_or_challenge_hash
    ):
        raise HTTPException(401, "Invalid or expired challenge")
    try:
        key = load_pem_public_key(actor.user.fido2_public_key.encode())
        if not isinstance(key, Ed25519PublicKey):
            raise ValueError()
        key.verify(
            base64.b64decode(body.signature, validate=True),
            f"{item.id}:{body.nonce}:{item.action_context}:{item.payload_digest_sha256}".encode(),
        )
    except (InvalidSignature, ValueError, TypeError):
        raise HTTPException(401, "Invalid digital signature")
    item.status = "VERIFIED"
    item.verified_at = now()
    item.digital_signature_s3 = body.signature
    actor.session.current_acr = "S3"
    actor.session.step_up_s3_expires_at = now() + timedelta(minutes=5)
    audit(
        db,
        actor,
        "STEP_UP_S3",
        "auth_sessions",
        actor.session.id,
        {"action": item.action_context, "digest": item.payload_digest_sha256},
    )
    return {"access_token": rotate(actor.session), "acr": "S3", "expires_in": 300}


def consume_signature(db, actor, challenge_id, action, payload):
    item = db.scalar(
        select(m.StepUpChallenges)
        .where(m.StepUpChallenges.id == challenge_id)
        .with_for_update()
    )
    if (
        not item
        or item.session_id != actor.session.id
        or item.status != "VERIFIED"
        or item.action_context != action
        or item.payload_digest_sha256 != digest(canonical(payload))
        or aware(item.verified_at) + timedelta(minutes=5) <= now()
    ):
        raise HTTPException(403, "Action-bound signature required")
    item.status = "CONSUMED"
    return item.digital_signature_s3
