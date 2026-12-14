from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, Field, create_model
from sqlalchemy import select, func
from . import models as m
from .db import get_db, now
from .security import require, public, audit, get_record, profile, hash_password
from .auth import Input, consume_signature

router = APIRouter(prefix="/api/v1", tags=["PH2 Academic administration"])


class UserCreate(Input):
    username: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    email: str = Field(
        min_length=5, max_length=255, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
    )
    password: str = Field(min_length=12, max_length=128)


class RoleGrant(Input):
    user_id: str
    role_code: str = Field(pattern="^ROLE_(ADMIN|BOARD|TEACHER|STUDENT)$")
    valid_until: AwareDatetime | None = None
    challenge_id: str


class AccountStatus(Input):
    account_status: str = Field(pattern="^(ACTIVE|PERM_LOCKED|EXPIRED_CONTRACT)$")
    challenge_id: str


@router.post("/admin/users", status_code=201)
def create_user(
    body: UserCreate,
    actor=Depends(require("ADMIN")),
    db=Depends(get_db, scope="function"),
):
    item = m.Users(
        username=body.username,
        email=body.email,
        password_hash=hash_password(body.password),
        must_change_password=True,
        created_by=actor.user.id,
    )
    db.add(item)
    db.flush()
    audit(
        db, actor, "CREATE", "users", item.id, {"username": item.username}, "UC-ADM-05"
    )
    return public(item)


@router.get("/admin/users")
def users(
    offset: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    actor=Depends(require("ADMIN")),
    db=Depends(get_db, scope="function"),
):
    return {
        "items": [
            public(x)
            for x in db.scalars(
                select(m.Users).order_by(m.Users.username).offset(offset).limit(limit)
            )
        ],
        "total": db.scalar(select(func.count()).select_from(m.Users)),
    }


@router.post("/admin/users/roles")
def grant(
    body: RoleGrant,
    actor=Depends(require("ADMIN", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    get_record(db, m.Users, body.user_id)
    payload = body.model_dump(mode="json", exclude={"challenge_id"})
    signature = consume_signature(
        db, actor, body.challenge_id, "ROLE_ASSIGN_S3", payload
    )
    if body.valid_until and body.valid_until <= now():
        raise HTTPException(422, "Role expiration must be in the future")
    item = db.scalar(
        select(m.UserRoles).where(
            m.UserRoles.user_id == body.user_id, m.UserRoles.role_code == body.role_code
        )
    )
    if item:
        item.is_active = True
        item.valid_until = body.valid_until
        item.assigned_by = actor.user.id
        item.assigned_s3_sig = signature
    else:
        item = m.UserRoles(
            user_id=body.user_id,
            role_code=body.role_code,
            assigned_by=actor.user.id,
            assigned_s3_sig=signature,
            valid_until=body.valid_until,
        )
        db.add(item)
    db.flush()
    audit(db, actor, "ROLE_ASSIGN_S3", "user_roles", item.id, payload, "UC-ADM-08")
    return public(item)


@router.patch("/admin/users/{user_id}/status")
def status(
    user_id: str,
    body: AccountStatus,
    actor=Depends(require("ADMIN", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    if user_id == actor.user.id:
        raise HTTPException(409, "Cannot change own account status")
    item = get_record(db, m.Users, user_id)
    payload = {"user_id": user_id, "account_status": body.account_status}
    consume_signature(db, actor, body.challenge_id, "ACCOUNT_STATUS_S3", payload)
    item.account_status = body.account_status
    item.failed_login_count = 0
    item.locked_until = None
    for session in db.scalars(
        select(m.AuthSessions).where(m.AuthSessions.user_id == user_id)
    ):
        session.is_revoked = True
    audit(db, actor, "ACCOUNT_STATUS", "users", user_id, payload)
    return public(item)


# Every resource has an explicit allowlist. No arbitrary table names or grade mutation here.
CATALOG = {
    "academic-years": (
        m.AcademicYears,
        ("code", "name", "start_date", "end_date", "year_lock_deadline", "status"),
    ),
    "semesters": (
        m.Semesters,
        (
            "academic_year_id",
            "semester_no",
            "name",
            "start_date",
            "end_date",
            "grade_entry_deadline",
            "is_locked",
        ),
    ),
    "grade-levels": (m.GradeLevels, ("code", "name", "level_order")),
    "subjects": (
        m.Subjects,
        (
            "moet_subject_code",
            "name",
            "is_graded_numeric",
            "semester_weight_1",
            "semester_weight_2",
        ),
    ),
    "grading-policies": (
        m.GradingPolicies,
        (
            "academic_year_id",
            "grade_level_id",
            "oral_weight",
            "quiz_15m_weight",
            "period_45m_weight",
            "final_exam_weight",
            "min_pass_gpa",
            "late_submission_default_penalty",
        ),
    ),
    "teachers": (
        m.TeacherProfiles,
        (
            "user_id",
            "teacher_code",
            "full_name",
            "department_name",
            "teacher_type",
            "contract_start_date",
            "contract_end_date",
            "can_view_internal_council_docs",
        ),
    ),
    "students": (
        m.StudentProfiles,
        (
            "user_id",
            "student_code",
            "full_name",
            "date_of_birth",
            "gender",
            "parent_full_name",
            "address_masked",
        ),
    ),
    "classes": (
        m.Classes,
        (
            "academic_year_id",
            "grade_level_id",
            "class_code",
            "class_name",
            "homeroom_teacher_id",
            "room_number",
            "max_capacity",
        ),
    ),
    "enrollments": (
        m.ClassEnrollments,
        ("class_id", "student_id", "academic_year_id", "roll_number", "status"),
    ),
    "teaching-assignments": (
        m.TeachingAssignments,
        (
            "academic_year_id",
            "semester_id",
            "class_id",
            "subject_id",
            "teacher_id",
            "day_of_week",
            "period_slot",
        ),
    ),
}


def validate_catalog(db, resource, data):
    for key, value in data.items():
        if value is None:
            continue
        if key.endswith("_weight") and value <= 0:
            raise HTTPException(422, "Weights must be positive")
        if key in ("late_submission_default_penalty",) and not 0 <= value <= 100:
            raise HTTPException(422, "Penalty must be between 0 and 100")
    if (
        data.get("start_date")
        and data.get("end_date")
        and data["start_date"] > data["end_date"]
    ):
        raise HTTPException(422, "Invalid date range")
    if resource == "teachers" and data.get("teacher_type") not in (
        None,
        "REGULAR",
        "VISITING",
    ):
        raise HTTPException(422, "Invalid teacher type")
    if resource == "teachers" and data.get("teacher_type") == "VISITING":
        if not data.get("contract_end_date"):
            raise HTTPException(422, "Visiting teacher requires contract end date")
        data["can_view_internal_council_docs"] = False
    if resource == "grading-policies" and db.scalar(
        select(m.GradingPolicies.id).where(
            m.GradingPolicies.academic_year_id == data["academic_year_id"],
            m.GradingPolicies.grade_level_id == data["grade_level_id"],
        )
    ):
        raise HTTPException(
            409, "Grading policy already exists for this year and level"
        )
    if resource == "semesters":
        year = get_record(db, m.AcademicYears, data["academic_year_id"])
        if (
            not 1 <= data["semester_no"] <= 3
            or data["start_date"] < year.start_date
            or data["end_date"] > year.end_date
        ):
            raise HTTPException(422, "Semester number or date range invalid")
    if resource == "teaching-assignments":
        if not 2 <= data["day_of_week"] <= 7 or not 1 <= data["period_slot"] <= 10:
            raise HTTPException(422, "Invalid schedule slot")
        collision = db.scalar(
            select(m.TeachingAssignments.id).where(
                m.TeachingAssignments.semester_id == data["semester_id"],
                m.TeachingAssignments.day_of_week == data["day_of_week"],
                m.TeachingAssignments.period_slot == data["period_slot"],
                (m.TeachingAssignments.teacher_id == data["teacher_id"])
                | (m.TeachingAssignments.class_id == data["class_id"]),
            )
        )
        if collision:
            raise HTTPException(409, "Teacher or class schedule collision")
    # Validate all declared foreign keys before relying on database constraints.
    model = CATALOG[resource][0]
    for field, value in data.items():
        for fk in model.__table__.columns[field].foreign_keys:
            target = next(
                mapper.class_
                for mapper in m.Base.registry.mappers
                if mapper.local_table.name == fk.column.table.name
            )
            if value is not None:
                get_record(db, target, value)
    if resource in ("enrollments", "teaching-assignments"):
        classroom = get_record(db, m.Classes, data["class_id"])
        if classroom.academic_year_id != data["academic_year_id"]:
            raise HTTPException(422, "Class belongs to another academic year")
        if resource == "enrollments":
            count = db.scalar(
                select(func.count())
                .select_from(m.ClassEnrollments)
                .where(
                    m.ClassEnrollments.class_id == classroom.id,
                    m.ClassEnrollments.status == "ACTIVE",
                )
            )
            if count >= classroom.max_capacity:
                raise HTTPException(409, "Class capacity reached")
        else:
            semester = get_record(db, m.Semesters, data["semester_id"])
            if semester.academic_year_id != classroom.academic_year_id:
                raise HTTPException(422, "Semester belongs to another academic year")


def register_catalog(resource, model, fields):
    definitions = {}
    for name in fields:
        col = model.__table__.columns[name]
        typ = col.type.python_type
        if typ is datetime:
            typ = AwareDatetime
        default = (
            None
            if col.nullable
            else (
                col.default.arg
                if col.default and not callable(col.default.arg)
                else ...
            )
        )
        if typ is str:
            default = Field(
                default, max_length=getattr(col.type, "length", None) or 10000
            )
        definitions[name] = (typ | None if col.nullable else typ, default)
    schema = create_model(model.__name__ + "Create", __base__=Input, **definitions)

    def create(
        body, actor=Depends(require("ADMIN")), db=Depends(get_db, scope="function")
    ):
        data = body.model_dump()
        validate_catalog(db, resource, data)
        if resource == "students":
            from .security import encrypt

            data["parent_phone_enc"] = encrypt("")
        if resource == "teaching-assignments":
            data["approval_status"] = "DRAFT"
        for key in ("created_by", "updated_by"):
            if key in model.__table__.columns:
                data[key] = actor.user.id
        item = model(**data)
        db.add(item)
        db.flush()
        audit(db, actor, "CREATE", model.__tablename__, item.id, {"resource": resource})
        return public(item)

    create.__annotations__["body"] = schema
    create.__name__ = "create_" + resource.replace("-", "_")
    router.add_api_route(
        "/admin/" + resource, create, methods=["POST"], status_code=201
    )

    def listing(
        offset: int = Query(0, ge=0),
        limit: int = Query(30, ge=1, le=100),
        actor=Depends(require("ADMIN", "BOARD")),
        db=Depends(get_db, scope="function"),
    ):
        return {
            "items": [
                public(x)
                for x in db.scalars(
                    select(model).order_by(model.id).offset(offset).limit(limit)
                )
            ],
            "total": db.scalar(select(func.count()).select_from(model)),
        }

    listing.__name__ = "list_" + resource.replace("-", "_")
    router.add_api_route("/admin/" + resource, listing, methods=["GET"])


for resource, (model, fields) in CATALOG.items():
    register_catalog(resource, model, fields)


class ApproveSchedule(Input):
    challenge_id: str


@router.post("/board/teaching-assignments/{identity}/approve")
def approve_schedule(
    identity: str,
    body: ApproveSchedule,
    actor=Depends(require("BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    item = get_record(db, m.TeachingAssignments, identity)
    signature = consume_signature(
        db,
        actor,
        body.challenge_id,
        "SCHEDULE_APPROVE_S3",
        {"teaching_assignment_id": identity},
    )
    item.approval_status = "APPROVED"
    item.approved_by = actor.user.id
    item.approved_at = now()
    audit(
        db, actor, "APPROVE", "teaching_assignments", identity, {"signature": signature}
    )
    return public(item)


@router.get("/classes")
def my_classes(
    actor=Depends(require("BOARD", "TEACHER", "STUDENT", acr="S1")),
    db=Depends(get_db, scope="function"),
):
    # Staff never gain access with S1 through this shared route.
    if actor.scope != "STUDENT" and actor.session.current_acr == "S1":
        raise HTTPException(403, "STEP_UP_REQUIRED:S2")
    query = select(m.Classes)
    if actor.scope == "TEACHER":
        teacher = profile(db, actor, "TEACHER")
        assigned = select(m.TeachingAssignments.class_id).where(
            m.TeachingAssignments.teacher_id == teacher.id,
            m.TeachingAssignments.approval_status == "APPROVED",
        )
        query = query.where(
            (m.Classes.id.in_(assigned)) | (m.Classes.homeroom_teacher_id == teacher.id)
        )
    elif actor.scope == "STUDENT":
        student = profile(db, actor, "STUDENT")
        query = query.where(
            m.Classes.id.in_(
                select(m.ClassEnrollments.class_id).where(
                    m.ClassEnrollments.student_id == student.id,
                    m.ClassEnrollments.status == "ACTIVE",
                )
            )
        )
    return [public(x) for x in db.scalars(query.limit(200))]
