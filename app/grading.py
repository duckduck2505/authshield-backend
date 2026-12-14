from datetime import timedelta
from uuid import UUID
from decimal import Decimal, ROUND_HALF_UP
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import Field, model_validator
from sqlalchemy import select
from . import models as m
from .auth import Input, consume_signature
from .db import get_db, now, aware
from .security import (
    require,
    profile,
    class_scope,
    get_record,
    public,
    audit,
    digest,
    canonical,
)

router = APIRouter(prefix="/api/v1", tags=["PH4 Grades and maker-checker"])


class SheetCreate(Input):
    semester_id: str
    class_id: str
    subject_id: str


class GradeInput(Input):
    student_id: str
    oral_scores_json: list[Decimal] = Field(default_factory=list, max_length=30)
    quiz_15m_scores_json: list[Decimal] = Field(default_factory=list, max_length=30)
    period_45m_scores_json: list[Decimal] = Field(default_factory=list, max_length=30)
    final_exam_score: Decimal | None = Field(None, ge=0, le=10)


class Signed(Input):
    challenge_id: str


class LockGradeSheet(Signed):
    grade_sheet_id: str


class AppealCreate(Input):
    exam_grade_id: str
    score_component: str = Field(pattern="^FINAL_EXAM$")
    proposed_new_score: Decimal = Field(ge=0, le=10)
    reason: str = Field(min_length=10, max_length=5000)
    evidence_file_id: str
    challenge_id: str


class LegacyGrade(Input):
    student_code: str = Field(min_length=1, max_length=32)
    class_id: str = Field(min_length=1, max_length=36)
    grade_sheet_id: str | None = None
    tx1: Decimal = Field(ge=0, le=10)
    tx2: Decimal | None = Field(None, ge=0, le=10)
    exempt_tx2: bool = False
    midterm: Decimal = Field(ge=0, le=10)
    final_exam: Decimal = Field(ge=0, le=10)

    @model_validator(mode="after")
    def validate_exemption(self):
        if not self.exempt_tx2 and self.tx2 is None:
            raise ValueError("tx2 is required unless exempt")
        return self


def rank(score):
    if score >= 8:
        return "GIOI"
    if score >= Decimal("6.5"):
        return "KHA"
    return "TRUNG_BINH" if score >= 5 else "YEU"


@router.post("/grades/calculate")
def calculate_grade(body: LegacyGrade, actor=Depends(require("TEACHER", "BOARD"))):
    total = body.tx1 + 2 * body.midterm + 3 * body.final_exam
    denominator = 6
    if not body.exempt_tx2:
        total += body.tx2
        denominator += 1
    score = (total / denominator).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return {
        "student_code": body.student_code,
        "class_id": body.class_id,
        "average_score": float(score),
        "academic_rank": rank(score),
        "formula_version": "BR-031-SPEC-003",
    }


@router.put("/classes/{class_id}/grades")
def update_class_grade(
    class_id: str,
    body: LegacyGrade,
    actor=Depends(require("TEACHER")),
    db=Depends(get_db, scope="function"),
):
    try:
        class_uid = str(UUID(class_id))
    except ValueError:
        class_uid = None
    classroom = db.get(m.Classes, class_uid) if class_uid else None
    if classroom is None:
        matches = list(
            db.scalars(
                select(m.Classes).where(m.Classes.class_code == class_id).limit(2)
            )
        )
        if len(matches) != 1:
            raise HTTPException(409 if matches else 404, "Use the class UUID")
        classroom = matches[0]
    if body.class_id not in (classroom.id, classroom.class_code):
        raise HTTPException(422, "Class path and body mismatch")
    teacher = profile(db, actor, "TEACHER")
    query = select(m.ExamGradeSheets.id).where(
        m.ExamGradeSheets.class_id == classroom.id,
        m.ExamGradeSheets.assigned_teacher_id == teacher.id,
    )
    if body.grade_sheet_id:
        query = query.where(m.ExamGradeSheets.id == body.grade_sheet_id)
    sheets = list(db.scalars(query.limit(2)))
    if len(sheets) != 1:
        raise HTTPException(
            409 if len(sheets) > 1 else 403, "Select an assigned grade sheet"
        )
    student = db.scalar(
        select(m.StudentProfiles).where(
            m.StudentProfiles.student_code == body.student_code
        )
    )
    if not student:
        raise HTTPException(404, "Student not found")
    grades = update_grade(
        sheets[0],
        GradeInput(
            student_id=student.id,
            oral_scores_json=[body.tx1],
            quiz_15m_scores_json=[] if body.exempt_tx2 else [body.tx2],
            period_45m_scores_json=[body.midterm],
            final_exam_score=body.final_exam,
        ),
        actor,
        db,
    )
    score = grades["semester_average"].quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return {
        "student_code": body.student_code,
        "class_id": class_id,
        "average_score": float(score),
        "academic_rank": rank(score),
        "formula_version": "CONFIGURED-POLICY",
    }


def owned_sheet(db, actor, identity, write=False):
    item = db.scalar(
        select(m.ExamGradeSheets)
        .where(m.ExamGradeSheets.id == identity)
        .with_for_update()
    )
    if not item:
        raise HTTPException(404, "Grade sheet not found")
    if actor.scope == "TEACHER":
        teacher = profile(db, actor, "TEACHER")
        if item.assigned_teacher_id != teacher.id:
            classroom = get_record(db, m.Classes, item.class_id)
            if write or classroom.homeroom_teacher_id != teacher.id:
                raise HTTPException(403, "Grade sheet ownership denied")
        else:
            class_scope(db, actor, item.class_id, item.subject_id)
    elif actor.scope == "STUDENT":
        class_scope(db, actor, item.class_id)
    elif actor.scope != "BOARD":
        raise HTTPException(403, "Grade access forbidden")
    return item


def sheet_payload(db, item):
    rows = list(
        db.scalars(
            select(m.ExamGrades)
            .where(m.ExamGrades.grade_sheet_id == item.id)
            .order_by(m.ExamGrades.student_id)
        )
    )
    return {
        "grade_sheet_id": item.id,
        "grades": [
            {
                "student_id": r.student_id,
                "oral_scores_json": r.oral_scores_json,
                "quiz_15m_scores_json": r.quiz_15m_scores_json,
                "period_45m_scores_json": r.period_45m_scores_json,
                "final_exam_score": str(r.final_exam_score)
                if r.final_exam_score is not None
                else None,
                "semester_average": str(r.semester_average)
                if r.semester_average is not None
                else None,
            }
            for r in rows
        ],
    }


def average(db, sheet, data):
    classroom = get_record(db, m.Classes, sheet.class_id)
    policy = db.scalar(
        select(m.GradingPolicies).where(
            m.GradingPolicies.academic_year_id == classroom.academic_year_id,
            m.GradingPolicies.grade_level_id == classroom.grade_level_id,
        )
    )
    if not policy:
        raise HTTPException(409, "Configure grading policy first")
    weights = [
        policy.oral_weight,
        policy.quiz_15m_weight,
        policy.period_45m_weight,
        policy.final_exam_weight,
    ]
    groups = [
        data.oral_scores_json,
        data.quiz_15m_scores_json,
        data.period_45m_scores_json,
        [] if data.final_exam_score is None else [data.final_exam_score],
    ]
    total = Decimal(0)
    denominator = 0
    for scores, weight in zip(groups, weights):
        for score in scores:
            if not Decimal(0) <= score <= Decimal(10):
                raise HTTPException(422, "Scores must be between 0 and 10")
            total += score * weight
            denominator += weight
    return (
        (total / denominator).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
        if denominator
        else None
    )


@router.post("/teacher/grade-sheets", status_code=201)
def create_sheet(
    body: SheetCreate,
    actor=Depends(require("TEACHER")),
    db=Depends(get_db, scope="function"),
):
    classroom = class_scope(db, actor, body.class_id, body.subject_id)
    semester = get_record(db, m.Semesters, body.semester_id)
    if semester.academic_year_id != classroom.academic_year_id or semester.is_locked:
        raise HTTPException(409, "Semester unavailable")
    teacher = profile(db, actor, "TEACHER")
    if not db.scalar(
        select(m.TeachingAssignments.id)
        .where(
            m.TeachingAssignments.class_id == body.class_id,
            m.TeachingAssignments.subject_id == body.subject_id,
            m.TeachingAssignments.semester_id == body.semester_id,
            m.TeachingAssignments.teacher_id == teacher.id,
            m.TeachingAssignments.approval_status == "APPROVED",
        )
        .limit(1)
    ):
        raise HTTPException(403, "No approved assignment for this semester")
    item = m.ExamGradeSheets(**body.model_dump(), assigned_teacher_id=teacher.id)
    db.add(item)
    db.flush()
    audit(db, actor, "CREATE", "exam_grade_sheets", item.id)
    return public(item)


@router.get("/teacher/grade-sheets")
@router.get("/board/grade-sheets")
def grade_sheets(
    request: Request,
    actor=Depends(require("TEACHER", "BOARD")),
    db=Depends(get_db, scope="function"),
):
    expected = "TEACHER" if request.url.path.startswith("/api/v1/teacher/") else "BOARD"
    if actor.scope != expected:
        raise HTTPException(403, "Workspace forbidden")
    query = (
        select(m.ExamGradeSheets, m.Classes.class_code, m.Subjects.name)
        .join(m.Classes, m.Classes.id == m.ExamGradeSheets.class_id)
        .join(m.Subjects, m.Subjects.id == m.ExamGradeSheets.subject_id)
    )
    if actor.scope == "TEACHER":
        teacher = profile(db, actor, "TEACHER")
        query = query.where(m.ExamGradeSheets.assigned_teacher_id == teacher.id)
    return {
        "items": [
            public(sheet) | {"class_code": code, "subject_name": name}
            for sheet, code, name in db.execute(
                query.order_by(m.ExamGradeSheets.id).limit(200)
            )
        ]
    }


@router.get("/grades/sheets/{identity}")
def get_sheet(
    identity: str,
    actor=Depends(require("BOARD", "TEACHER", "STUDENT", acr="S1")),
    db=Depends(get_db, scope="function"),
):
    if actor.scope != "STUDENT" and actor.session.current_acr == "S1":
        raise HTTPException(403, "STEP_UP_REQUIRED:S2")
    item = owned_sheet(db, actor, identity)
    query = select(m.ExamGrades).where(m.ExamGrades.grade_sheet_id == identity)
    if actor.scope == "STUDENT":
        query = query.where(m.ExamGrades.student_id == profile(db, actor, "STUDENT").id)
    return {"sheet": public(item), "grades": [public(x) for x in db.scalars(query)]}


@router.get("/teacher/grade-sheets/{identity}/signing-payload")
@router.get("/board/grade-sheets/{identity}/signing-payload")
def signing_payload(
    identity: str,
    actor=Depends(require("TEACHER", "BOARD")),
    db=Depends(get_db, scope="function"),
):
    sheet = owned_sheet(db, actor, identity, write=actor.scope == "TEACHER")
    payload = sheet_payload(db, sheet)
    return {
        "action_context": "GRADE_LOCK_S3"
        if actor.scope == "TEACHER"
        else "GRADE_BOARD_SIGN_S3",
        "payload": payload,
        "canonical": canonical(payload),
        "payload_digest_sha256": digest(canonical(payload)),
    }


@router.put("/teacher/grade-sheets/{identity}/grades")
def update_grade(
    identity: str,
    body: GradeInput,
    actor=Depends(require("TEACHER")),
    db=Depends(get_db, scope="function"),
):
    sheet = owned_sheet(db, actor, identity, write=True)
    semester = get_record(db, m.Semesters, sheet.semester_id)
    if (
        sheet.sheet_status != "DRAFT"
        or semester.is_locked
        or aware(semester.grade_entry_deadline) < now()
    ):
        raise HTTPException(423, "Sheet locked; use approved appeal correction")
    if not db.scalar(
        select(m.ClassEnrollments.id).where(
            m.ClassEnrollments.class_id == sheet.class_id,
            m.ClassEnrollments.student_id == body.student_id,
            m.ClassEnrollments.status == "ACTIVE",
        )
    ):
        raise HTTPException(403, "Student is not enrolled in this class")
    row = db.scalar(
        select(m.ExamGrades).where(
            m.ExamGrades.grade_sheet_id == identity,
            m.ExamGrades.student_id == body.student_id,
        )
    )
    if not row:
        row = m.ExamGrades(
            grade_sheet_id=identity,
            student_id=body.student_id,
            last_modified_by=actor.user.id,
        )
        db.add(row)
    for key, value in body.model_dump(exclude={"student_id"}).items():
        setattr(
            row, key, [float(x) for x in value] if isinstance(value, list) else value
        )
    row.semester_average = average(db, sheet, body)
    row.last_modified_by = actor.user.id
    row.updated_at = now()
    db.flush()
    audit(
        db,
        actor,
        "GRADE_UPDATE",
        "exam_grades",
        row.id,
        {"average": str(row.semester_average)},
        "UC-TCH-02",
    )
    return public(row)


@router.post("/teacher/grade-sheets/{identity}/lock-s3")
def lock_sheet(
    identity: str,
    body: Signed,
    actor=Depends(require("TEACHER", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    sheet = owned_sheet(db, actor, identity, write=True)
    if sheet.sheet_status not in ("DRAFT", "UNLOCKED_FOR_EDIT"):
        raise HTTPException(409, "Sheet already locked")
    # Lock order for grade operations is sheet, then appeal and grade.
    approved = list(
        db.scalars(
            select(m.GradeAppeals)
            .where(
                m.GradeAppeals.grade_sheet_id == identity,
                m.GradeAppeals.status == "APPROVED",
            )
            .with_for_update()
        )
    )
    pending = False
    for appeal in approved:
        grade = get_record(db, m.ExamGrades, appeal.exam_grade_id)
        if grade.unlock_expires_at and aware(grade.unlock_expires_at) > now():
            pending = True
        else:
            appeal.status = "EXPIRED_WINDOW"
            grade.status = "LOCKED_S3"
            grade.unlock_expires_at = None
            audit(db, actor, "APPEAL_EXPIRED", "grade_appeals", appeal.id)
    if pending:
        raise HTTPException(
            409, "Complete or expire approved corrections before locking"
        )
    payload = sheet_payload(db, sheet)
    if not payload["grades"]:
        raise HTTPException(409, "Cannot lock empty grade sheet")
    sheet.teacher_s3_sig = consume_signature(
        db, actor, body.challenge_id, "GRADE_LOCK_S3", payload
    )
    sheet.sheet_digest_sha256 = digest(canonical(payload))
    sheet.sheet_status = "LOCKED_S3"
    sheet.teacher_locked_at = now()
    sheet.unlock_window_expires_at = None
    for row in db.scalars(
        select(m.ExamGrades).where(m.ExamGrades.grade_sheet_id == identity)
    ):
        row.status = "LOCKED_S3"
        row.unlock_expires_at = None
    audit(
        db,
        actor,
        "LOCK_S3",
        "exam_grade_sheets",
        identity,
        {"digest": sheet.sheet_digest_sha256, "signature": sheet.teacher_s3_sig},
        "UC-TCH-07",
    )
    return public(sheet)


@router.post("/teacher/grades/lock-s3")
def lock_sheet_by_body(
    body: LockGradeSheet,
    actor=Depends(require("TEACHER", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    return lock_sheet(body.grade_sheet_id, body, actor, db)


@router.post("/grades/appeal/create", status_code=201)
def create_appeal(
    body: AppealCreate,
    actor=Depends(require("TEACHER", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    grade = get_record(db, m.ExamGrades, body.exam_grade_id)
    sheet = owned_sheet(db, actor, grade.grade_sheet_id, write=True)
    if sheet.sheet_status != "LOCKED_S3" or grade.final_exam_score is None:
        raise HTTPException(409, "Only locked final-exam scores support appeal")
    file = get_record(db, m.StoredFile, body.evidence_file_id)
    if file.owner_user_id != actor.user.id:
        raise HTTPException(403, "Evidence ownership denied")
    existing = db.scalar(
        select(m.GradeAppeals.id).where(
            m.GradeAppeals.exam_grade_id == grade.id,
            m.GradeAppeals.status.in_(["PENDING_APPROVAL", "APPROVED"]),
        )
    )
    if existing:
        raise HTTPException(409, "Appeal already pending")
    payload = body.model_dump(mode="json", exclude={"challenge_id"})
    sig = consume_signature(db, actor, body.challenge_id, "APPEAL_CREATE_S3", payload)
    audit_id = audit(
        db,
        actor,
        "APPEAL_CREATE",
        "exam_grades",
        grade.id,
        {
            "old_score": str(grade.final_exam_score),
            "new_score": str(body.proposed_new_score),
        },
        "UC-TCH-08",
    )
    item = m.GradeAppeals(
        appeal_code="GA-" + now().strftime("%Y") + "-" + m.uid()[:12],
        exam_grade_id=grade.id,
        grade_sheet_id=sheet.id,
        student_id=grade.student_id,
        score_component=body.score_component,
        old_score=grade.final_exam_score,
        proposed_new_score=body.proposed_new_score,
        reason=body.reason,
        evidence_file_uri=file.id,
        maker_id=actor.user.id,
        maker_s3_sig=sig,
        worm_audit_id=audit_id,
    )
    db.add(item)
    db.flush()
    return public(item)


@router.get("/board/appeals")
def appeals(
    limit: int = Query(50, ge=1, le=100),
    actor=Depends(require("BOARD")),
    db=Depends(get_db, scope="function"),
):
    return [
        public(x)
        for x in db.scalars(
            select(m.GradeAppeals)
            .order_by(m.GradeAppeals.created_at.desc())
            .limit(limit)
        )
    ]


@router.get("/teacher/appeals")
def teacher_appeals(
    actor=Depends(require("TEACHER")), db=Depends(get_db, scope="function")
):
    return [
        public(x)
        for x in db.scalars(
            select(m.GradeAppeals)
            .where(m.GradeAppeals.maker_id == actor.user.id)
            .order_by(m.GradeAppeals.created_at.desc())
            .limit(100)
        )
    ]


class AppealDecision(Signed):
    appeal_id: str
    decision: str = Field(pattern="^(APPROVED|REJECTED)$")


@router.post("/board/appeals/approve")
def decide_appeal(
    body: AppealDecision,
    actor=Depends(require("BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    try:
        appeal_uid = str(UUID(body.appeal_id))
    except ValueError:
        lookup = m.GradeAppeals.appeal_code == body.appeal_id
    else:
        lookup = m.GradeAppeals.id == appeal_uid
    item = db.scalar(select(m.GradeAppeals).where(lookup))
    if not item:
        raise HTTPException(404, "Appeal not found")
    if body.decision == "APPROVED":
        return approve(item.id, body, actor, db)
    item = db.scalar(
        select(m.GradeAppeals)
        .where(m.GradeAppeals.id == item.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if item.maker_id == actor.user.id:
        raise HTTPException(403, "SoD-02: maker must differ from checker")
    if item.status != "PENDING_APPROVAL":
        raise HTTPException(409, "Appeal already decided")
    item.checker_s3_sig = consume_signature(
        db, actor, body.challenge_id, "APPEAL_REJECT_S3", {"appeal_id": item.id}
    )
    item.checker_id = actor.user.id
    item.status = "REJECTED"
    audit(
        db,
        actor,
        "APPEAL_REJECT",
        "grade_appeals",
        item.id,
        {"signature": item.checker_s3_sig},
        "UC-BRD-06",
    )
    return public(item)


@router.post("/grades/approvals/{identity}/sign")
def legacy_approve(
    identity: str,
    body: Signed,
    actor=Depends(require("BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    item = decide_appeal(
        AppealDecision(
            appeal_id=identity, decision="APPROVED", challenge_id=body.challenge_id
        ),
        actor,
        db,
    )
    return {
        "approval_id": identity,
        "status": item["status"],
        "acr_verified": "S3",
        "signed_at": item["approved_at"],
    }


@router.post("/board/appeals/{identity}/approve")
def approve(
    identity: str,
    body: Signed,
    actor=Depends(require("BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    candidate = get_record(db, m.GradeAppeals, identity)
    sheet = owned_sheet(db, actor, candidate.grade_sheet_id)
    item = db.scalar(
        select(m.GradeAppeals)
        .where(m.GradeAppeals.id == identity)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if item.maker_id == actor.user.id:
        raise HTTPException(403, "SoD-02: maker must differ from checker")
    if item.status != "PENDING_APPROVAL":
        raise HTTPException(409, "Appeal already decided")
    if sheet.sheet_status not in ("LOCKED_S3", "UNLOCKED_FOR_EDIT"):
        raise HTTPException(409, "Only teacher-signed sheets can accept corrections")
    payload = {
        "appeal_id": identity,
        "proposed_new_score": str(item.proposed_new_score),
    }
    item.checker_s3_sig = consume_signature(
        db, actor, body.challenge_id, "APPEAL_APPROVE_S3", payload
    )
    item.checker_id = actor.user.id
    item.status = "APPROVED"
    item.approved_at = now()
    deadline = item.approved_at + timedelta(hours=24)
    grade = get_record(db, m.ExamGrades, item.exam_grade_id)
    sheet.sheet_status = "UNLOCKED_FOR_EDIT"
    if (
        not sheet.unlock_window_expires_at
        or aware(sheet.unlock_window_expires_at) < deadline
    ):
        sheet.unlock_window_expires_at = deadline
    grade.status = "UNLOCKED_FOR_EDIT"
    grade.unlock_expires_at = deadline
    audit(
        db,
        actor,
        "UNLOCK_MAKER_CHECKER",
        "grade_appeals",
        identity,
        {
            "expires_at": deadline.isoformat(),
            "maker_signature": item.maker_s3_sig,
            "checker_signature": item.checker_s3_sig,
        },
        "UC-BRD-06",
    )
    return public(item)


@router.post("/teacher/appeals/{identity}/apply")
def apply_correction(
    identity: str,
    actor=Depends(require("TEACHER")),
    db=Depends(get_db, scope="function"),
):
    candidate = get_record(db, m.GradeAppeals, identity)
    if candidate.maker_id != actor.user.id:
        raise HTTPException(403, "Appeal ownership denied")
    sheet = owned_sheet(db, actor, candidate.grade_sheet_id, write=True)
    item = db.scalar(
        select(m.GradeAppeals)
        .where(m.GradeAppeals.id == identity)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    grade = get_record(db, m.ExamGrades, item.exam_grade_id)
    if (
        item.status != "APPROVED"
        or not grade.unlock_expires_at
        or aware(grade.unlock_expires_at) <= now()
    ):
        raise HTTPException(423, "Correction window expired or unavailable")
    if grade.final_exam_score != item.old_score:
        raise HTTPException(409, "Original score changed")
    grade.final_exam_score = item.proposed_new_score
    data = GradeInput(
        student_id=grade.student_id,
        oral_scores_json=grade.oral_scores_json,
        quiz_15m_scores_json=grade.quiz_15m_scores_json,
        period_45m_scores_json=grade.period_45m_scores_json,
        final_exam_score=grade.final_exam_score,
    )
    grade.semester_average = average(db, sheet, data)
    grade.last_modified_by = actor.user.id
    grade.updated_at = now()
    grade.status = "LOCKED_S3"
    grade.unlock_expires_at = None
    item.status = "COMPLETED_EDIT"
    audit(
        db,
        actor,
        "APPEAL_CORRECTION",
        "exam_grades",
        grade.id,
        {
            "appeal_id": identity,
            "old": str(item.old_score),
            "new": str(grade.final_exam_score),
        },
    )
    return public(grade)


@router.post("/board/grade-sheets/{identity}/sign")
def board_sign(
    identity: str,
    body: Signed,
    actor=Depends(require("BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    sheet = owned_sheet(db, actor, identity)
    if sheet.sheet_status != "LOCKED_S3":
        raise HTTPException(409, "Teacher must lock sheet first")
    if db.scalar(
        select(m.GradeAppeals.id)
        .where(
            m.GradeAppeals.grade_sheet_id == identity,
            m.GradeAppeals.status.in_(["PENDING_APPROVAL", "APPROVED"]),
        )
        .limit(1)
    ):
        raise HTTPException(409, "Resolve open appeals before final signing")
    payload = sheet_payload(db, sheet)
    if digest(canonical(payload)) != sheet.sheet_digest_sha256:
        raise HTTPException(409, "Grade sheet digest mismatch")
    sheet.board_s3_sig = consume_signature(
        db, actor, body.challenge_id, "GRADE_BOARD_SIGN_S3", payload
    )
    sheet.board_approver_id = actor.user.id
    sheet.board_signed_at = now()
    sheet.sheet_status = "BOARD_FINAL_SIGNED"
    audit(
        db,
        actor,
        "BOARD_SIGN",
        "exam_grade_sheets",
        identity,
        {"signature": sheet.board_s3_sig},
    )
    return public(sheet)
