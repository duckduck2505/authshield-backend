from datetime import date, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from math import ceil
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, Field
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.exc import IntegrityError

from . import models as m
from .auth import Input
from .db import aware, get_db, now
from .school_files import (
    download_response,
    owned_file,
    router as file_router,
    school_access,
)
from .security import audit, class_scope, get_record, profile, public, require

router = APIRouter(prefix="/api/v1", tags=["PH3/5/6 School"])
school_router = APIRouter()
SCHOOL_TZ = timezone(timedelta(hours=7))
as_student = require("STUDENT", acr="S1")
as_teacher = require("TEACHER")
as_board = require("BOARD")


def enrolled(db, student_id, class_id):
    return (
        db.scalar(
            select(m.ClassEnrollments.id).where(
                m.ClassEnrollments.student_id == student_id,
                m.ClassEnrollments.class_id == class_id,
                m.ClassEnrollments.status == "ACTIVE",
            )
        )
        is not None
    )


def enrolled_classes(student_id):
    return select(m.ClassEnrollments.class_id).where(
        m.ClassEnrollments.student_id == student_id,
        m.ClassEnrollments.status == "ACTIVE",
    )


def teacher_slots(teacher_id):
    return select(m.TeachingAssignments.id).where(
        m.TeachingAssignments.teacher_id == teacher_id,
        m.TeachingAssignments.approval_status == "APPROVED",
    )


def check_slot(db, actor, slot_id, *, lock=False):
    query = select(m.TeachingAssignments).where(m.TeachingAssignments.id == slot_id)
    slot = db.scalar(query.with_for_update() if lock else query)
    if (
        not slot
        or slot.approval_status != "APPROVED"
        or slot.teacher_id != profile(db, actor, "TEACHER").id
    ):
        raise HTTPException(404, "Approved teaching assignment not found")
    return slot


def schedule_rows(db, *, student_id=None, teacher_id=None):
    slot = m.TeachingAssignments
    query = (
        select(
            slot,
            m.Classes.class_code,
            m.Subjects.name,
            m.TeacherProfiles.full_name,
            m.Semesters.name,
        )
        .join(m.Classes, slot.class_id == m.Classes.id)
        .join(m.Subjects, slot.subject_id == m.Subjects.id)
        .join(m.TeacherProfiles, slot.teacher_id == m.TeacherProfiles.id)
        .join(m.Semesters, slot.semester_id == m.Semesters.id)
        .where(slot.approval_status == "APPROVED")
    )
    if student_id is not None:
        query = query.where(slot.class_id.in_(enrolled_classes(student_id)))
    if teacher_id is not None:
        query = query.where(slot.teacher_id == teacher_id)
    return [
        dict(
            public(item),
            class_code=class_code,
            subject_name=subject_name,
            teacher_name=teacher_name,
            semester_name=semester_name,
        )
        for item, class_code, subject_name, teacher_name, semester_name in db.execute(
            query.order_by(slot.day_of_week, slot.period_slot, slot.id).limit(300)
        )
    ]


@router.get("/student/dashboard")
def dashboard(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    student = profile(db, actor, "STUDENT")
    classes = db.scalars(
        select(m.Classes)
        .where(m.Classes.id.in_(enrolled_classes(student.id)))
        .order_by(m.Classes.class_code)
    )
    return {
        "profile": public(student),
        "classes": [public(row) for row in classes],
        "schedule": schedule_rows(db, student_id=student.id),
    }


@router.get("/student/grades")
def student_grades(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    student = profile(db, actor, "STUDENT")
    query = (
        select(m.ExamGrades, m.Subjects.name, m.Semesters.name, m.Classes.class_code)
        .join(m.ExamGradeSheets, m.ExamGrades.grade_sheet_id == m.ExamGradeSheets.id)
        .join(m.Subjects, m.ExamGradeSheets.subject_id == m.Subjects.id)
        .join(m.Semesters, m.ExamGradeSheets.semester_id == m.Semesters.id)
        .join(m.Classes, m.ExamGradeSheets.class_id == m.Classes.id)
        .where(
            m.ExamGrades.student_id == student.id, m.ExamGrades.status == "LOCKED_S3"
        )
        .order_by(m.Semesters.start_date.desc(), m.Subjects.name)
    )
    return {
        "items": [
            dict(
                public(row, ("last_modified_by",)),
                subject_name=subject,
                semester_name=semester,
                class_code=class_code,
            )
            for row, subject, semester, class_code in db.execute(query)
        ]
    }


@router.get("/student/conduct")
def student_conduct(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    student = profile(db, actor, "STUDENT")
    query = select(m.ConductAndContactBooks).where(
        m.ConductAndContactBooks.student_id == student.id
    )
    return {"items": [public(row, ("ai_draft_comment",)) for row in db.scalars(query)]}


@router.get("/student/attendance")
def student_attendance(
    limit: int = Query(100, ge=1, le=300),
    offset: int = Query(0, ge=0),
    actor=Depends(as_student),
    db=Depends(get_db, scope="function"),
):
    student = profile(db, actor, "STUDENT")
    log = m.ClassLogbooks
    query = (
        select(
            m.PeriodAttendances,
            log.teaching_date,
            log.period_slot,
            m.Classes.class_code,
            m.Subjects.name,
        )
        .join(log, m.PeriodAttendances.logbook_id == log.id)
        .join(
            m.TeachingAssignments,
            log.teaching_assignment_id == m.TeachingAssignments.id,
        )
        .join(m.Subjects, m.TeachingAssignments.subject_id == m.Subjects.id)
        .join(m.Classes, log.class_id == m.Classes.id)
        .where(m.PeriodAttendances.student_id == student.id)
        .order_by(log.teaching_date.desc(), log.period_slot.desc(), log.id)
        .offset(offset)
        .limit(limit)
    )
    return {
        "items": [
            dict(
                public(item),
                teaching_date=day,
                period_slot=slot,
                class_code=class_code,
                subject_name=subject,
            )
            for item, day, slot, class_code, subject in db.execute(query)
        ]
    }


@router.get("/teacher/schedule")
def teacher_schedule(actor=Depends(as_teacher), db=Depends(get_db, scope="function")):
    return {"items": schedule_rows(db, teacher_id=profile(db, actor, "TEACHER").id)}


@router.get("/teacher/logbooks")
def teacher_logbooks(actor=Depends(as_teacher), db=Depends(get_db, scope="function")):
    teacher = profile(db, actor, "TEACHER")
    log = m.ClassLogbooks
    query = (
        select(log, m.Classes.class_code, m.Subjects.name)
        .join(m.Classes, log.class_id == m.Classes.id)
        .join(
            m.TeachingAssignments,
            log.teaching_assignment_id == m.TeachingAssignments.id,
        )
        .join(m.Subjects, m.TeachingAssignments.subject_id == m.Subjects.id)
        .where(log.teaching_assignment_id.in_(teacher_slots(teacher.id)))
        .order_by(log.teaching_date.desc(), log.id)
        .limit(200)
    )
    return {
        "items": [
            dict(public(row), class_code=class_code, subject_name=subject)
            for row, class_code, subject in db.execute(query)
        ]
    }


@router.get("/teacher/teaching-assignments/{slot_id}/roster")
def roster(
    slot_id: str, actor=Depends(as_teacher), db=Depends(get_db, scope="function")
):
    slot = check_slot(db, actor, slot_id)
    query = (
        select(m.StudentProfiles, m.ClassEnrollments.roll_number)
        .join(m.ClassEnrollments, m.ClassEnrollments.student_id == m.StudentProfiles.id)
        .where(
            m.ClassEnrollments.class_id == slot.class_id,
            m.ClassEnrollments.status == "ACTIVE",
        )
        .order_by(m.ClassEnrollments.roll_number)
    )
    return {
        "items": [
            {
                "id": student.id,
                "student_id": student.id,
                "student_code": student.student_code,
                "full_name": student.full_name,
                "roll_number": number,
            }
            for student, number in db.execute(query)
        ]
    }


class AttendanceEntry(Input):
    student_id: str
    attendance_status: Literal["PRESENT", "EXCUSED_ABSENT", "UNEXCUSED_ABSENT", "LATE"]
    note: str | None = Field(None, max_length=255)


class AttendanceWrite(Input):
    teaching_assignment_id: str
    teaching_date: date
    lesson_topic: str = Field(min_length=1, max_length=255)
    teacher_remarks: str = Field("", max_length=5000)
    period_rating: Literal["A", "B", "C", "D"] = "A"
    entries: list[AttendanceEntry] = Field(min_length=1, max_length=150)


@router.post("/teacher/attendance")
def record_attendance(
    body: AttendanceWrite,
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    slot = check_slot(db, actor, body.teaching_assignment_id, lock=True)
    semester = get_record(db, m.Semesters, slot.semester_id)
    school_today = now().astimezone(SCHOOL_TZ).date()
    if (
        not semester.start_date
        <= body.teaching_date
        <= min(semester.end_date, school_today)
        or body.teaching_date.weekday() + 2 != slot.day_of_week
    ):
        raise HTTPException(422, "Date does not match the approved teaching schedule")
    student_ids = [entry.student_id for entry in body.entries]
    if len(student_ids) != len(set(student_ids)):
        raise HTTPException(422, "Duplicate students")
    active_ids = set(
        db.scalars(
            select(m.ClassEnrollments.student_id).where(
                m.ClassEnrollments.class_id == slot.class_id,
                m.ClassEnrollments.status == "ACTIVE",
                m.ClassEnrollments.student_id.in_(student_ids),
            )
        )
    )
    if active_ids != set(student_ids):
        raise HTTPException(403, "Student is not enrolled in this class")
    book = db.scalar(
        select(m.ClassLogbooks).where(
            m.ClassLogbooks.teaching_assignment_id == slot.id,
            m.ClassLogbooks.teaching_date == body.teaching_date,
        )
    )
    if not book:
        book = m.ClassLogbooks(
            teaching_assignment_id=slot.id,
            teaching_date=body.teaching_date,
            class_id=slot.class_id,
            teacher_id=slot.teacher_id,
            period_slot=slot.period_slot,
        )
        db.add(book)
    book.lesson_topic = body.lesson_topic
    book.teacher_remarks = body.teacher_remarks
    book.period_rating = body.period_rating
    book.signed_by_teacher_at = now()
    db.flush()
    recorded_rows = {
        row.student_id: row
        for row in db.scalars(
            select(m.PeriodAttendances).where(
                m.PeriodAttendances.logbook_id == book.id,
                m.PeriodAttendances.student_id.in_(student_ids),
            )
        )
    }
    result = []
    for entry in body.entries:
        row = recorded_rows.get(entry.student_id)
        if row is None:
            row = m.PeriodAttendances(
                logbook_id=book.id,
                student_id=entry.student_id,
                recorded_by=slot.teacher_id,
            )
            db.add(row)
        row.attendance_status = entry.attendance_status
        row.note = entry.note
        row.recorded_at = now()
        result.append(row)
    db.flush()
    audit(
        db,
        actor,
        "RECORD_ATTENDANCE",
        "period_attendances",
        book.id,
        {"count": len(result)},
        "UC-TCH-01",
    )
    return {"logbook": public(book), "items": [public(row) for row in result]}


class LeaveRequest(Input):
    class_id: str
    from_date: date
    to_date: date
    reason: str = Field(min_length=3, max_length=3000)
    file_id: str | None = None


class LeaveDecision(Input):
    status: Literal["APPROVED", "REJECTED"]


@router.get("/student/leave-requests")
def student_leaves(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    student = profile(db, actor, "STUDENT")
    query = select(m.StudentLeaveRequests).where(
        m.StudentLeaveRequests.student_id == student.id
    )
    return {
        "items": [
            public(row)
            for row in db.scalars(
                query.order_by(m.StudentLeaveRequests.created_at.desc()).limit(200)
            )
        ]
    }


@router.post("/student/leave-requests", status_code=201)
def create_leave(
    body: LeaveRequest, actor=Depends(as_student), db=Depends(get_db, scope="function")
):
    student = profile(db, actor, "STUDENT")
    classroom = class_scope(db, actor, body.class_id)
    if body.from_date > body.to_date:
        raise HTTPException(422, "Leave start must precede end")
    duplicate = db.scalar(
        select(m.StudentLeaveRequests.id)
        .where(
            m.StudentLeaveRequests.student_id == student.id,
            m.StudentLeaveRequests.class_id == classroom.id,
            m.StudentLeaveRequests.status.in_(("PENDING", "APPROVED")),
            m.StudentLeaveRequests.from_date <= body.to_date,
            m.StudentLeaveRequests.to_date >= body.from_date,
        )
        .limit(1)
    )
    if duplicate:
        raise HTTPException(409, "Overlapping leave request")
    item = m.StudentLeaveRequests(
        student_id=student.id,
        class_id=classroom.id,
        from_date=body.from_date,
        to_date=body.to_date,
        reason=body.reason,
        homeroom_teacher_id=classroom.homeroom_teacher_id,
        attachment_uri=owned_file(db, actor, body.file_id).id if body.file_id else None,
    )
    db.add(item)
    db.flush()
    audit(db, actor, "CREATE", "student_leave_requests", item.id, use_case="UC-STU-10")
    return public(item)


@router.get("/teacher/leave-requests")
def teacher_leaves(actor=Depends(as_teacher), db=Depends(get_db, scope="function")):
    teacher = profile(db, actor, "TEACHER")
    query = (
        select(m.StudentLeaveRequests, m.StudentProfiles.full_name)
        .join(m.Classes, m.StudentLeaveRequests.class_id == m.Classes.id)
        .join(
            m.StudentProfiles, m.StudentProfiles.id == m.StudentLeaveRequests.student_id
        )
        .where(m.Classes.homeroom_teacher_id == teacher.id)
        .order_by(m.StudentLeaveRequests.created_at.desc())
        .limit(200)
    )
    return {
        "items": [
            dict(public(row), student_name=name) for row, name in db.execute(query)
        ]
    }


@router.patch("/teacher/leave-requests/{request_id}")
def review_leave(
    request_id: str,
    body: LeaveDecision,
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    item = db.scalar(
        select(m.StudentLeaveRequests)
        .where(m.StudentLeaveRequests.id == request_id)
        .with_for_update()
    )
    if item is None:
        raise HTTPException(404, "Leave request not found")
    class_scope(db, actor, item.class_id, homeroom=True)
    if item.status != "PENDING":
        raise HTTPException(409, "Leave request already reviewed")
    item.status = body.status
    item.reviewed_at = now()
    audit(
        db,
        actor,
        "REVIEW",
        "student_leave_requests",
        item.id,
        {"status": item.status},
        "UC-TCH-14",
    )
    return public(item)


@router.get("/teacher/leave-requests/{request_id}/attachment")
def leave_attachment(
    request_id: str, actor=Depends(as_teacher), db=Depends(get_db, scope="function")
):
    item = get_record(db, m.StudentLeaveRequests, request_id)
    class_scope(db, actor, item.class_id, homeroom=True)
    return download_response(get_record(db, m.StoredFile, item.attachment_uri))


class AssignmentWrite(Input):
    teaching_assignment_id: str
    title: str = Field(min_length=1, max_length=255)
    instructions: str = Field(min_length=1, max_length=12000)
    deadline: AwareDatetime
    late_close_at: AwareDatetime
    max_attempts: int = Field(3, ge=1, le=20)
    penalty_rate: Decimal | None = Field(None, ge=0, le=100, decimal_places=2)


class SubmissionWrite(Input):
    file_id: str


class SubmissionGrade(Input):
    raw_score: Decimal = Field(ge=0, le=10, decimal_places=2)
    teacher_feedback: str = Field("", max_length=8000)


def assignment_query():
    return (
        select(m.Assignments, m.Classes.class_code, m.Subjects.name)
        .join(m.Classes, m.Assignments.class_id == m.Classes.id)
        .join(m.Subjects, m.Assignments.subject_id == m.Subjects.id)
        .join(
            m.TeachingAssignments,
            m.Assignments.teaching_assignment_id == m.TeachingAssignments.id,
        )
        .where(m.TeachingAssignments.approval_status == "APPROVED")
        .order_by(m.Assignments.deadline, m.Assignments.id)
    )


@router.get("/student/assignments")
def list_student_assignments(
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    actor=Depends(as_student),
    db=Depends(get_db, scope="function"),
):
    student = profile(db, actor, "STUDENT")
    assignments = list(
        db.execute(
            assignment_query()
            .where(m.Assignments.class_id.in_(enrolled_classes(student.id)))
            .offset(offset)
            .limit(limit)
        )
    )
    ids = [item.id for item, _, _ in assignments]
    submissions = {}
    for item in db.scalars(
        select(m.AssignmentSubmissions)
        .where(
            m.AssignmentSubmissions.student_id == student.id,
            m.AssignmentSubmissions.assignment_id.in_(ids),
        )
        .order_by(m.AssignmentSubmissions.attempt_number.desc())
    ):
        submissions.setdefault(item.assignment_id, []).append(
            public(item, ("ai_suggested_score", "ai_suggested_feedback"))
        )
    return {
        "items": [
            dict(
                public(row),
                subject_name=subject,
                class_code=class_code,
                attempts=len(submissions.get(row.id, [])),
                submissions=submissions.get(row.id, []),
            )
            for row, class_code, subject in assignments
        ]
    }


@router.get("/teacher/assignments")
def list_teacher_assignments(
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    teacher = profile(db, actor, "TEACHER")
    query = (
        assignment_query()
        .where(m.Assignments.teaching_assignment_id.in_(teacher_slots(teacher.id)))
        .offset(offset)
        .limit(limit)
    )
    return {
        "items": [
            dict(public(row), subject_name=subject, class_code=class_code)
            for row, class_code, subject in db.execute(query)
        ]
    }


@router.post("/teacher/assignments", status_code=201)
def create_assignment(
    body: AssignmentWrite,
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    slot = check_slot(db, actor, body.teaching_assignment_id)
    if body.deadline <= now() or body.late_close_at < body.deadline:
        raise HTTPException(
            422, "Use a future deadline and a closing time at or after the deadline"
        )
    penalty = body.penalty_rate
    if penalty is None:
        classroom = get_record(db, m.Classes, slot.class_id)
        policy = db.scalar(
            select(m.GradingPolicies).where(
                m.GradingPolicies.academic_year_id == classroom.academic_year_id,
                m.GradingPolicies.grade_level_id == classroom.grade_level_id,
            )
        )
        penalty = policy.late_submission_default_penalty if policy else Decimal("10.00")
    deadline = body.deadline.astimezone(timezone.utc)
    late_close = body.late_close_at.astimezone(timezone.utc)
    item = m.Assignments(
        **body.model_dump(exclude={"penalty_rate", "deadline", "late_close_at"}),
        penalty_rate=penalty,
        deadline=deadline,
        late_close_at=late_close,
        teacher_id=slot.teacher_id,
        class_id=slot.class_id,
        subject_id=slot.subject_id,
    )
    db.add(item)
    db.flush()
    audit(db, actor, "CREATE", "assignments", item.id, use_case="UC-TCH-05")
    return public(item)


@router.post("/student/assignments/{assignment_id}/submit")
def submit_assignment(
    assignment_id: str,
    body: SubmissionWrite,
    actor=Depends(as_student),
    db=Depends(get_db, scope="function"),
):
    assignment = db.scalar(
        select(m.Assignments).where(m.Assignments.id == assignment_id).with_for_update()
    )
    if assignment is None:
        raise HTTPException(404, "Assignment not found")
    student = profile(db, actor, "STUDENT")
    if not enrolled(db, student.id, assignment.class_id):
        raise HTTPException(403, "Student is not enrolled in this class")
    slot = get_record(db, m.TeachingAssignments, assignment.teaching_assignment_id)
    if (
        slot.approval_status != "APPROVED"
        or assignment.assignment_type != "HOMEWORK_FILE"
    ):
        raise HTTPException(409, "Assignment unavailable for file submission")
    submitted = now()
    if submitted > aware(assignment.late_close_at):
        raise HTTPException(423, "Submission window closed")
    file = owned_file(db, actor, body.file_id)
    attempt = (
        db.scalar(
            select(func.max(m.AssignmentSubmissions.attempt_number)).where(
                m.AssignmentSubmissions.assignment_id == assignment.id,
                m.AssignmentSubmissions.student_id == student.id,
            )
        )
        or 0
    ) + 1
    if attempt > assignment.max_attempts:
        raise HTTPException(400, "Maximum submission attempts reached")
    delay = (submitted - aware(assignment.deadline)).total_seconds()
    item = m.AssignmentSubmissions(
        assignment_id=assignment.id,
        student_id=student.id,
        attempt_number=attempt,
        file_url=file.id,
        file_hash=file.sha256,
        submitted_at=submitted,
        is_late=delay > 0,
        late_minutes=max(0, ceil(delay / 60)),
        penalty_percent=assignment.penalty_rate if delay > 0 else Decimal(0),
    )
    db.add(item)
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(
            409, "Submission changed concurrently; refresh and retry"
        ) from exc
    audit(
        db,
        actor,
        "SUBMIT",
        "assignment_submissions",
        item.id,
        {"attempt": attempt, "late": item.is_late, "sha256": file.sha256},
        "UC-STU-07",
    )
    submission = dict(
        public(item, ("ai_suggested_score", "ai_suggested_feedback")),
        file_name=file.filename,
    )
    return dict(submission, submission=submission, message="Submission recorded")


def teacher_assignment(db, actor, assignment_id):
    assignment = get_record(db, m.Assignments, assignment_id)
    check_slot(db, actor, assignment.teaching_assignment_id)
    return assignment


@router.get("/teacher/assignments/{assignment_id}/submissions")
def assignment_submissions(
    assignment_id: str,
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    teacher_assignment(db, actor, assignment_id)
    query = (
        select(
            m.AssignmentSubmissions,
            m.StudentProfiles.full_name,
            m.StudentProfiles.student_code,
        )
        .join(
            m.StudentProfiles,
            m.StudentProfiles.id == m.AssignmentSubmissions.student_id,
        )
        .where(m.AssignmentSubmissions.assignment_id == assignment_id)
        .order_by(
            m.AssignmentSubmissions.submitted_at.desc(), m.AssignmentSubmissions.id
        )
        .offset(offset)
        .limit(limit)
    )
    return {
        "items": [
            dict(public(row), student_name=name, student_code=code)
            for row, name, code in db.execute(query)
        ]
    }


@router.get("/teacher/submissions/{submission_id}/file")
def download_submission(
    submission_id: str, actor=Depends(as_teacher), db=Depends(get_db, scope="function")
):
    item = get_record(db, m.AssignmentSubmissions, submission_id)
    teacher_assignment(db, actor, item.assignment_id)
    return download_response(get_record(db, m.StoredFile, item.file_url))


@router.patch("/teacher/submissions/{submission_id}/grade")
def grade_submission(
    submission_id: str,
    body: SubmissionGrade,
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    item = db.scalar(
        select(m.AssignmentSubmissions)
        .where(m.AssignmentSubmissions.id == submission_id)
        .with_for_update()
    )
    if item is None:
        raise HTTPException(404, "Submission not found")
    assignment = teacher_assignment(db, actor, item.assignment_id)
    item.raw_score = body.raw_score
    item.final_score = (body.raw_score * (100 - item.penalty_percent) / 100).quantize(
        Decimal("0.01"), ROUND_HALF_UP
    )
    item.teacher_feedback = body.teacher_feedback
    item.graded_by = assignment.teacher_id
    item.graded_at = now()
    audit(
        db,
        actor,
        "GRADE",
        "assignment_submissions",
        item.id,
        {"raw_score": str(item.raw_score), "final_score": str(item.final_score)},
        "UC-TCH-06",
    )
    return public(item)


class MaterialWrite(Input):
    teaching_assignment_id: str
    title: str = Field(min_length=1, max_length=255)
    file_id: str
    visibility_scope: Literal["CLASS_STUDENTS", "INTERNAL_COUNCIL_ONLY"] = (
        "CLASS_STUDENTS"
    )


def material_filter(actor, db):
    material = m.LearningMaterials
    if actor.scope == "STUDENT":
        student = profile(db, actor, "STUDENT")
        return and_(
            material.visibility_scope == "CLASS_STUDENTS",
            material.class_id.in_(enrolled_classes(student.id)),
        )
    teacher = profile(db, actor, "TEACHER")
    slots = select(m.TeachingAssignments.id).where(
        m.TeachingAssignments.teacher_id == teacher.id,
        m.TeachingAssignments.approval_status == "APPROVED",
        m.TeachingAssignments.class_id == material.class_id,
        m.TeachingAssignments.subject_id == material.subject_id,
    )
    if teacher.teacher_type == "VISITING" or not teacher.can_view_internal_council_docs:
        return and_(slots.exists(), material.visibility_scope == "CLASS_STUDENTS")
    return or_(
        slots.exists(),
        and_(
            material.class_id.is_(None),
            material.visibility_scope == "INTERNAL_COUNCIL_ONLY",
        ),
    )


def materials_for(db, actor):
    material = m.LearningMaterials
    query = (
        select(material, m.Subjects.name, m.Classes.class_code)
        .join(m.Subjects, m.Subjects.id == material.subject_id)
        .outerjoin(m.Classes, m.Classes.id == material.class_id)
        .where(material_filter(actor, db))
        .order_by(material.created_at.desc())
        .limit(200)
    )
    return {
        "items": [
            dict(
                public(row),
                subject_name=subject,
                class_code=class_code,
                file_id=row.file_storage_uri,
            )
            for row, subject, class_code in db.execute(query)
        ]
    }


@router.get("/teacher/materials")
def teacher_materials(actor=Depends(as_teacher), db=Depends(get_db, scope="function")):
    return materials_for(db, actor)


@router.get("/student/materials")
def student_materials(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    return materials_for(db, actor)


@router.post("/teacher/materials", status_code=201)
def create_material(
    body: MaterialWrite, actor=Depends(as_teacher), db=Depends(get_db, scope="function")
):
    slot = check_slot(db, actor, body.teaching_assignment_id)
    teacher = profile(db, actor, "TEACHER")
    if body.visibility_scope == "INTERNAL_COUNCIL_ONLY" and (
        teacher.teacher_type == "VISITING" or not teacher.can_view_internal_council_docs
    ):
        raise HTTPException(403, "Council-only material permission required")
    file = owned_file(db, actor, body.file_id)
    item = m.LearningMaterials(
        class_id=slot.class_id,
        subject_id=slot.subject_id,
        uploaded_by_teacher_id=slot.teacher_id,
        title=body.title,
        visibility_scope=body.visibility_scope,
        file_storage_uri=file.id,
        file_sha256=file.sha256,
        mime_type=file.mime_type,
        is_vector_indexed=False,
    )
    db.add(item)
    db.flush()
    audit(
        db,
        actor,
        "CREATE",
        "learning_materials",
        item.id,
        {"sha256": file.sha256},
        "UC-TCH-04",
    )
    return dict(public(item), file_id=file.id)


@router.get("/materials/{material_id}/download")
def download_material(
    material_id: str, actor=Depends(school_access), db=Depends(get_db, scope="function")
):
    if actor.scope not in ("TEACHER", "STUDENT"):
        raise HTTPException(403, "Workspace forbidden")
    item = db.scalar(
        select(m.LearningMaterials).where(
            m.LearningMaterials.id == material_id, material_filter(actor, db)
        )
    )
    if item is None:
        raise HTTPException(404, "Material not found")
    return download_response(get_record(db, m.StoredFile, item.file_storage_uri))


class QuestionWrite(Input):
    class_id: str
    subject_id: str
    question_title: str = Field(min_length=1, max_length=255)
    question_body: str = Field(min_length=1, max_length=10000)


class AnswerWrite(Input):
    answer_body: str = Field(min_length=1, max_length=10000)


@router.get("/student/qa")
def student_questions(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    student = profile(db, actor, "STUDENT")
    query = (
        select(m.TeacherStudentQa, m.Subjects.name)
        .join(m.Subjects, m.Subjects.id == m.TeacherStudentQa.subject_id)
        .where(m.TeacherStudentQa.student_id == student.id)
        .order_by(m.TeacherStudentQa.created_at.desc())
        .limit(200)
    )
    return {
        "items": [
            dict(public(row), subject_name=subject)
            for row, subject in db.execute(query)
        ]
    }


@router.post("/student/qa", status_code=201)
def ask_teacher(
    body: QuestionWrite, actor=Depends(as_student), db=Depends(get_db, scope="function")
):
    student = profile(db, actor, "STUDENT")
    class_scope(db, actor, body.class_id)
    slot = db.scalar(
        select(m.TeachingAssignments)
        .where(
            m.TeachingAssignments.class_id == body.class_id,
            m.TeachingAssignments.subject_id == body.subject_id,
            m.TeachingAssignments.approval_status == "APPROVED",
        )
        .order_by(m.TeachingAssignments.day_of_week, m.TeachingAssignments.period_slot)
        .limit(1)
    )
    if slot is None:
        raise HTTPException(
            409, "No approved teaching assignment for class and subject"
        )
    item = m.TeacherStudentQa(
        **body.model_dump(), student_id=student.id, teacher_id=slot.teacher_id
    )
    db.add(item)
    db.flush()
    audit(db, actor, "ASK", "teacher_student_qa", item.id, use_case="UC-STU-09")
    return public(item)


@router.get("/teacher/qa")
def teacher_questions(actor=Depends(as_teacher), db=Depends(get_db, scope="function")):
    teacher = profile(db, actor, "TEACHER")
    qa = m.TeacherStudentQa
    slots = select(m.TeachingAssignments.id).where(
        m.TeachingAssignments.class_id == qa.class_id,
        m.TeachingAssignments.subject_id == qa.subject_id,
        m.TeachingAssignments.teacher_id == teacher.id,
        m.TeachingAssignments.approval_status == "APPROVED",
    )
    query = (
        select(qa, m.Subjects.name, m.StudentProfiles.full_name)
        .join(m.Subjects, m.Subjects.id == qa.subject_id)
        .join(m.StudentProfiles, m.StudentProfiles.id == qa.student_id)
        .where(qa.teacher_id == teacher.id, slots.exists())
        .order_by(qa.created_at.desc())
        .limit(200)
    )
    return {
        "items": [
            dict(public(row), subject_name=subject, student_name=name)
            for row, subject, name in db.execute(query)
        ]
    }


@router.put("/teacher/qa/{question_id}/answer")
def answer_teacher_question(
    question_id: str,
    body: AnswerWrite,
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    teacher = profile(db, actor, "TEACHER")
    item = db.scalar(
        select(m.TeacherStudentQa)
        .where(m.TeacherStudentQa.id == question_id)
        .with_for_update()
    )
    if item is None or item.teacher_id != teacher.id:
        raise HTTPException(404, "Question not found")
    class_scope(db, actor, item.class_id, item.subject_id)
    if item.status == "CLOSED":
        raise HTTPException(409, "Question is closed")
    item.answer_body = body.answer_body
    item.answered_at = now()
    item.status = "TEACHER_VERIFIED"
    audit(db, actor, "ANSWER", "teacher_student_qa", item.id, use_case="UC-STU-09")
    return public(item)


class ConductWrite(Input):
    student_id: str
    semester_id: str
    conduct_grade: Literal["TOT", "KHA", "DAT", "CHUA_DAT"]
    homeroom_comment: str = Field(min_length=1, max_length=8000)


@router.get("/teacher/homeroom/{class_id}")
def homeroom(
    class_id: str, actor=Depends(as_teacher), db=Depends(get_db, scope="function")
):
    classroom = class_scope(db, actor, class_id, homeroom=True)
    student_query = (
        select(m.StudentProfiles, m.ClassEnrollments.roll_number)
        .join(m.ClassEnrollments, m.ClassEnrollments.student_id == m.StudentProfiles.id)
        .where(
            m.ClassEnrollments.class_id == class_id,
            m.ClassEnrollments.status == "ACTIVE",
        )
        .order_by(m.ClassEnrollments.roll_number)
    )
    grade_query = (
        select(m.ExamGrades, m.Subjects.name)
        .join(m.ExamGradeSheets, m.ExamGradeSheets.id == m.ExamGrades.grade_sheet_id)
        .join(m.Subjects, m.Subjects.id == m.ExamGradeSheets.subject_id)
        .where(m.ExamGradeSheets.class_id == class_id)
    )
    conduct = db.scalars(
        select(m.ConductAndContactBooks).where(
            m.ConductAndContactBooks.class_id == class_id
        )
    )
    return {
        "class": public(classroom),
        "students": [
            dict(public(row), roll_number=number)
            for row, number in db.execute(student_query)
        ],
        "grades": [
            dict(public(row), subject_name=subject)
            for row, subject in db.execute(grade_query)
        ],
        "conduct": [public(row) for row in conduct],
    }


@router.put("/teacher/homeroom/{class_id}/conduct")
def record_conduct(
    class_id: str,
    body: ConductWrite,
    actor=Depends(as_teacher),
    db=Depends(get_db, scope="function"),
):
    classroom = class_scope(db, actor, class_id, homeroom=True)
    teacher = profile(db, actor, "TEACHER")
    semester = get_record(db, m.Semesters, body.semester_id)
    if semester.academic_year_id != classroom.academic_year_id or semester.is_locked:
        raise HTTPException(409, "Semester unavailable")
    if not enrolled(db, body.student_id, classroom.id):
        raise HTTPException(403, "Student is not enrolled in this class")
    item = db.scalar(
        select(m.ConductAndContactBooks)
        .where(
            m.ConductAndContactBooks.student_id == body.student_id,
            m.ConductAndContactBooks.semester_id == body.semester_id,
        )
        .with_for_update()
    )
    if item is None:
        item = m.ConductAndContactBooks(
            student_id=body.student_id, class_id=classroom.id, semester_id=semester.id
        )
        db.add(item)
    elif item.class_id != classroom.id:
        raise HTTPException(
            409, "Another class recorded conduct for this student and semester"
        )
    item.conduct_grade = body.conduct_grade
    item.homeroom_comment = body.homeroom_comment
    item.evaluated_by = teacher.id
    item.updated_at = now()
    db.flush()
    audit(
        db,
        actor,
        "EVALUATE",
        "conduct_and_contact_books",
        item.id,
        {"conduct_grade": body.conduct_grade},
        "UC-TCH-13",
    )
    return public(item)


@router.get("/student/tuition")
def student_tuition(actor=Depends(as_student), db=Depends(get_db, scope="function")):
    student = profile(db, actor, "STUDENT")
    invoices = db.scalars(
        select(m.TuitionInvoices)
        .where(m.TuitionInvoices.student_id == student.id)
        .order_by(m.TuitionInvoices.due_date.desc())
        .limit(200)
    )
    payments = db.scalars(
        select(m.TuitionPayments)
        .where(m.TuitionPayments.student_id == student.id)
        .order_by(m.TuitionPayments.paid_at.desc())
        .limit(200)
    )
    return {
        "items": [public(row) for row in invoices],
        "payments": [
            public(row, ("webhook_hmac_sha256", "authenticated_session_id"))
            for row in payments
        ],
    }


class InvoiceWrite(Input):
    student_id: str
    semester_id: str
    total_amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    due_date: date


@router.post("/board/tuition-invoices", status_code=201)
def create_invoice(
    body: InvoiceWrite, actor=Depends(as_board), db=Depends(get_db, scope="function")
):
    student = get_record(db, m.StudentProfiles, body.student_id)
    semester = get_record(db, m.Semesters, body.semester_id)
    registered = db.scalar(
        select(m.ClassEnrollments.id)
        .where(
            m.ClassEnrollments.student_id == student.id,
            m.ClassEnrollments.academic_year_id == semester.academic_year_id,
        )
        .limit(1)
    )
    if not registered:
        raise HTTPException(409, "Student is not enrolled in this academic year")
    item = m.TuitionInvoices(
        **body.model_dump(),
        academic_year_id=semester.academic_year_id,
        remaining_debt=body.total_amount,
        invoice_code=f"TUI-{m.uid().replace('-', '')[:24]}",
    )
    db.add(item)
    db.flush()
    audit(
        db,
        actor,
        "CREATE",
        "tuition_invoices",
        item.id,
        {"amount": str(item.total_amount)},
        "UC-BRD-11",
    )
    return public(item)


def grade_distribution(db):
    grade = m.ExamGrades
    sheet = m.ExamGradeSheets
    query = (
        select(func.avg(grade.semester_average), func.min(grade.semester_average))
        .join(sheet, sheet.id == grade.grade_sheet_id)
        .where(grade.status == "LOCKED_S3", grade.semester_average.is_not(None))
        .group_by(grade.student_id, sheet.semester_id)
    )
    counts = {"GIOI": 0, "KHA": 0, "TRUNG_BINH": 0, "YEU": 0}
    for mean, lowest in db.execute(query):
        if mean >= 8 and lowest >= Decimal("6.5"):
            rank = "GIOI"
        elif mean >= Decimal("6.5") and lowest >= 5:
            rank = "KHA"
        elif mean >= 5 and lowest >= Decimal("3.5"):
            rank = "TRUNG_BINH"
        else:
            rank = "YEU"
        counts[rank] += 1
    return counts


@router.get("/board/statistics")
def board_statistics(actor=Depends(as_board), db=Depends(get_db, scope="function")):
    def count(model, *condition):
        return db.scalar(select(func.count()).select_from(model).where(*condition))

    attendance = m.PeriodAttendances
    day = now().astimezone(SCHOOL_TZ).date()
    attendance_query = (
        select(
            func.count(),
            func.sum(
                case(
                    (attendance.attendance_status.in_(("PRESENT", "LATE")), 1), else_=0
                )
            ),
        )
        .select_from(attendance)
        .join(m.ClassLogbooks, m.ClassLogbooks.id == attendance.logbook_id)
        .where(m.ClassLogbooks.teaching_date == day)
    )
    attendance_total, present = db.execute(attendance_query).one()
    invoice = m.TuitionInvoices
    total, paid, debt = db.execute(
        select(
            func.sum(invoice.total_amount),
            func.sum(invoice.paid_amount),
            func.sum(invoice.remaining_debt),
        )
    ).one()
    locked = count(
        m.ExamGradeSheets,
        m.ExamGradeSheets.sheet_status.in_(("LOCKED_S3", "BOARD_FINAL_SIGNED")),
    )
    students = count(
        m.StudentProfiles, m.StudentProfiles.enrollment_status == "STUDYING"
    )
    attendance_rate = (
        round((present or 0) * 100 / attendance_total, 2) if attendance_total else None
    )
    ranks = grade_distribution(db)
    total_ranks = sum(ranks.values())
    return {
        "student_count": students,
        "total_students": students,
        "teacher_count": count(m.TeacherProfiles),
        "class_count": count(m.Classes),
        "attendance_rate": attendance_rate,
        "attendance_rate_today": attendance_rate,
        "locked_sheet_count": locked,
        "locked_grade_sheets": locked,
        "total_grade_sheets": count(m.ExamGradeSheets),
        "tuition_debt": debt or Decimal(0),
        "tuition_collection_rate": round((paid or 0) * 100 / total, 2)
        if total
        else None,
        "pending_appeal_count": count(
            m.GradeAppeals, m.GradeAppeals.status == "PENDING_APPROVAL"
        ),
        "grade_counts": ranks,
        "grade_distribution": {
            rank: round(amount * 100 / total_ranks, 2) if total_ranks else 0
            for rank, amount in ranks.items()
        },
    }


@router.get("/student/portal")
def student_portal(
    student_code: str | None = Query(None, alias="studentCode"),
    actor=Depends(as_student),
    db=Depends(get_db, scope="function"),
):
    student = profile(db, actor, "STUDENT")
    if student_code and student_code != student.student_code:
        raise HTTPException(403, "Student access limited to own profile")
    return {
        **dashboard(actor, db),
        "grades": student_grades(actor, db)["items"],
        "assignments": list_student_assignments(100, 0, actor, db)["items"],
        "invoices": student_tuition(actor, db)["items"],
        "leave_requests": student_leaves(actor, db)["items"],
        "qa_threads": student_questions(actor, db)["items"],
    }


class MessageWrite(Input):
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1, max_length=10000)


class FeedbackReview(Input):
    status: Literal["DIRECTED", "RESOLVED"]
    resolution_directive: str = Field(min_length=1, max_length=10000)


@router.get("/announcements")
def announcements(actor=Depends(school_access), db=Depends(get_db, scope="function")):
    model = m.SchoolAnnouncementsFeedbacks
    query = select(model).where(
        model.record_type == "SCHOOL_ANNOUNCEMENT", model.status == "PUBLISHED"
    )
    return {
        "items": [
            public(row, ("assigned_board_leader_id", "resolution_directive"))
            for row in db.scalars(query.order_by(model.created_at.desc()).limit(100))
        ]
    }


@router.post("/board/announcements", status_code=201)
def publish_announcement(
    body: MessageWrite, actor=Depends(as_board), db=Depends(get_db, scope="function")
):
    item = m.SchoolAnnouncementsFeedbacks(
        **body.model_dump(),
        record_type="SCHOOL_ANNOUNCEMENT",
        status="PUBLISHED",
        created_by_user_id=actor.user.id,
    )
    db.add(item)
    db.flush()
    audit(
        db,
        actor,
        "PUBLISH",
        "school_announcements_feedbacks",
        item.id,
        use_case="UC-BRD-12",
    )
    return public(item)


@router.post("/feedback", status_code=201)
def create_feedback(
    body: MessageWrite,
    actor=Depends(school_access),
    db=Depends(get_db, scope="function"),
):
    if actor.scope not in ("TEACHER", "STUDENT"):
        raise HTTPException(403, "Workspace forbidden")
    item = m.SchoolAnnouncementsFeedbacks(
        **body.model_dump(),
        record_type="FEEDBACK_COMPLAINT",
        status="PENDING_REVIEW",
        created_by_user_id=actor.user.id,
    )
    db.add(item)
    db.flush()
    audit(
        db,
        actor,
        "CREATE_FEEDBACK",
        "school_announcements_feedbacks",
        item.id,
        use_case="UC-BRD-13",
    )
    return public(item)


@router.get("/feedback")
def list_feedback(actor=Depends(school_access), db=Depends(get_db, scope="function")):
    if actor.scope not in ("BOARD", "TEACHER", "STUDENT"):
        raise HTTPException(403, "Workspace forbidden")
    model = m.SchoolAnnouncementsFeedbacks
    query = select(model).where(model.record_type == "FEEDBACK_COMPLAINT")
    if actor.scope != "BOARD":
        query = query.where(model.created_by_user_id == actor.user.id)
    return {
        "items": [
            public(row)
            for row in db.scalars(query.order_by(model.created_at.desc()).limit(100))
        ]
    }


@router.patch("/board/feedback/{feedback_id}")
def review_feedback(
    feedback_id: str,
    body: FeedbackReview,
    actor=Depends(as_board),
    db=Depends(get_db, scope="function"),
):
    model = m.SchoolAnnouncementsFeedbacks
    item = db.scalar(
        select(model)
        .where(model.id == feedback_id, model.record_type == "FEEDBACK_COMPLAINT")
        .with_for_update()
    )
    if item is None:
        raise HTTPException(404, "Feedback not found")
    if item.status == "RESOLVED":
        raise HTTPException(409, "Feedback already resolved")
    item.assigned_board_leader_id = actor.user.id
    item.status = body.status
    item.resolution_directive = body.resolution_directive
    audit(
        db,
        actor,
        "REVIEW_FEEDBACK",
        "school_announcements_feedbacks",
        item.id,
        {"status": item.status},
        "UC-BRD-13",
    )
    return public(item)


class BudgetWrite(Input):
    academic_year_id: str
    title: str = Field(min_length=1, max_length=255)
    estimated_cost: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    file_id: str | None = None


class BudgetReview(Input):
    status: Literal["APPROVED", "REJECTED"]


@router.post("/teacher/facility-budgets", status_code=201)
def request_budget(
    body: BudgetWrite, actor=Depends(as_teacher), db=Depends(get_db, scope="function")
):
    teacher = profile(db, actor, "TEACHER")
    if teacher.teacher_type == "VISITING":
        raise HTTPException(403, "Regular teacher required")
    get_record(db, m.AcademicYears, body.academic_year_id)
    item = m.FacilityBudgetRequests(
        **body.model_dump(exclude={"file_id"}),
        department_name=teacher.department_name,
        requested_by=actor.user.id,
        attachment_uri=owned_file(db, actor, body.file_id).id if body.file_id else None,
    )
    db.add(item)
    db.flush()
    audit(
        db, actor, "REQUEST", "facility_budget_requests", item.id, use_case="UC-BRD-10"
    )
    return public(item)


@router.get("/board/facility-budgets")
def board_budgets(actor=Depends(as_board), db=Depends(get_db, scope="function")):
    query = (
        select(m.FacilityBudgetRequests)
        .order_by(m.FacilityBudgetRequests.created_at.desc())
        .limit(200)
    )
    return {"items": [public(row) for row in db.scalars(query)]}


@router.patch("/board/facility-budgets/{budget_id}")
def review_budget(
    budget_id: str,
    body: BudgetReview,
    actor=Depends(as_board),
    db=Depends(get_db, scope="function"),
):
    item = db.scalar(
        select(m.FacilityBudgetRequests)
        .where(m.FacilityBudgetRequests.id == budget_id)
        .with_for_update()
    )
    if item is None:
        raise HTTPException(404, "Budget request not found")
    if item.requested_by == actor.user.id:
        raise HTTPException(403, "Requester cannot decide own budget request")
    if item.status != "PENDING":
        raise HTTPException(409, "Budget request already decided")
    item.status = body.status
    item.approved_by_board_id = actor.user.id
    item.decided_at = now()
    audit(
        db,
        actor,
        "DECIDE",
        "facility_budget_requests",
        item.id,
        {"status": item.status},
        "UC-BRD-10",
    )
    return public(item)


@router.get("/board/students/{student_id}")
def board_student_profile(
    student_id: str, actor=Depends(as_board), db=Depends(get_db, scope="function")
):
    item = get_record(db, m.StudentProfiles, student_id)
    enrollments = db.scalars(
        select(m.ClassEnrollments).where(m.ClassEnrollments.student_id == item.id)
    )
    grades = db.scalars(select(m.ExamGrades).where(m.ExamGrades.student_id == item.id))
    conduct = db.scalars(
        select(m.ConductAndContactBooks).where(
            m.ConductAndContactBooks.student_id == item.id
        )
    )
    return {
        "profile": public(item),
        "enrollments": [public(row) for row in enrollments],
        "grades": [public(row) for row in grades],
        "conduct": [public(row) for row in conduct],
    }


class TeacherEvaluation(Input):
    annual_evaluation_rating: str = Field(min_length=1, max_length=32)


@router.patch("/board/teachers/{teacher_id}/evaluation")
def evaluate_teacher(
    teacher_id: str,
    body: TeacherEvaluation,
    actor=Depends(as_board),
    db=Depends(get_db, scope="function"),
):
    item = get_record(db, m.TeacherProfiles, teacher_id)
    if item.user_id == actor.user.id:
        raise HTTPException(403, "Cannot evaluate own teaching profile")
    item.annual_evaluation_rating = body.annual_evaluation_rating
    audit(
        db,
        actor,
        "EVALUATE",
        "teacher_profiles",
        item.id,
        body.model_dump(),
        "UC-BRD-09",
    )
    return public(item)


school_router.include_router(router)
school_router.include_router(file_router)
router = school_router
