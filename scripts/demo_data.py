"""Synthetic showcase for the four AuthShield workspaces."""

from contextlib import contextmanager, suppress
from datetime import timedelta, timezone
from decimal import Decimal
from uuid import uuid4

from botocore.exceptions import BotoCoreError, ClientError

from app import models as m
from app.db import now
from app.grading import GradeInput, average, sheet_payload
from app.school_files import delete_object, write_object
from app.security import audit, canonical, digest


LOCAL_SCHOOL_TZ = timezone(timedelta(hours=7))
DEMO_IMPORT_SIGNATURE = "SYNTHETIC-SHOWCASE-IMPORT"


@contextmanager
def showcase_storage():
    created = []
    try:
        yield created
    except BaseException:
        for key in created:
            with suppress(BotoCoreError, ClientError, OSError):
                delete_object(key)
        raise


def add_text_file(db, objects, owner, filename, content):
    data = content.encode("utf-8")
    key = f"showcase-{uuid4().hex}.txt"
    write_object(key, data, "text/plain")
    objects.append(key)
    file = m.StoredFile(
        owner_user_id=owner.id,
        object_key=key,
        filename=filename,
        mime_type="text/plain",
        sha256=digest(data),
        size=len(data),
    )
    db.add(file)
    db.flush()
    return file


def add_grade(db, sheet, student, maker, *, scores, status):
    data = GradeInput(
        student_id=student.id,
        oral_scores_json=[scores[0]],
        quiz_15m_scores_json=[scores[1]],
        period_45m_scores_json=[scores[2]],
        final_exam_score=scores[3],
    )
    grade = m.ExamGrades(
        grade_sheet_id=sheet.id,
        student_id=student.id,
        oral_scores_json=[float(item) for item in data.oral_scores_json],
        quiz_15m_scores_json=[float(item) for item in data.quiz_15m_scores_json],
        period_45m_scores_json=[float(item) for item in data.period_45m_scores_json],
        final_exam_score=data.final_exam_score,
        semester_average=average(db, sheet, data),
        last_modified_by=maker.id,
        status=status,
    )
    db.add(grade)
    db.flush()
    return grade


def add_showcase(
    db,
    objects,
    *,
    users,
    teacher,
    students,
    year,
    semester,
    classroom,
    other,
    subject,
    slot,
    draft_sheet,
):
    """Extend the standalone development fixture without external integrations."""
    current = now()
    today = current.astimezone(LOCAL_SCHOOL_TZ).date()
    first, second = students
    teacher_user = users["demo-teacher"]
    student_user = users["demo-student"]
    board_user = users["demo-board"]
    teacher.full_name = "Nguyễn Minh Anh (demo)"
    first.full_name = "Trần Minh An (demo)"
    second.full_name = "Lê Gia Bảo (demo)"
    classroom.room_number = "A101"
    other.room_number = "A102"

    language = m.Subjects(moet_subject_code="TIENG_ANH", name="Tiếng Anh")
    db.add(language)
    db.flush()
    db.add_all(
        [
            m.TeachingAssignments(
                academic_year_id=year.id,
                semester_id=semester.id,
                class_id=classroom.id,
                subject_id=language.id,
                teacher_id=teacher.id,
                day_of_week=4,
                period_slot=2,
                approval_status="APPROVED",
                approved_by=board_user.id,
                approved_at=current,
            ),
            m.TeachingAssignments(
                academic_year_id=year.id,
                semester_id=semester.id,
                class_id=other.id,
                subject_id=subject.id,
                teacher_id=teacher.id,
                day_of_week=5,
                period_slot=2,
                approval_status="DRAFT",
            ),
        ]
    )

    monday = today - timedelta(days=today.weekday())
    for index, attendance, topic in (
        (1, "PRESENT", "Hàm số bậc hai và bảng biến thiên"),
        (2, "LATE", "Luyện tập đồ thị parabol"),
        (3, "EXCUSED_ABSENT", "Ứng dụng hàm số vào bài toán thực tế"),
    ):
        book = m.ClassLogbooks(
            teaching_assignment_id=slot.id,
            class_id=classroom.id,
            teacher_id=teacher.id,
            teaching_date=monday - timedelta(weeks=index),
            period_slot=slot.period_slot,
            lesson_topic=topic,
            teacher_remarks="Tiết học mẫu để kiểm tra quy trình điểm danh.",
        )
        db.add(book)
        db.flush()
        db.add(
            m.PeriodAttendances(
                logbook_id=book.id,
                student_id=first.id,
                attendance_status=attendance,
                recorded_by=teacher.id,
            )
        )

    add_grade(db, draft_sheet, first, teacher_user, scores=(8, 9, 8, 9), status="DRAFT")
    sample_sheet = m.ExamGradeSheets(
        semester_id=semester.id,
        class_id=classroom.id,
        subject_id=language.id,
        assigned_teacher_id=teacher.id,
        sheet_status="LOCKED_S3",
        teacher_s3_sig=DEMO_IMPORT_SIGNATURE,
        teacher_locked_at=current - timedelta(days=2),
    )
    db.add(sample_sheet)
    db.flush()
    sample_grade = add_grade(
        db, sample_sheet, first, teacher_user, scores=(8, 8, 7, 8), status="LOCKED_S3"
    )
    sample_sheet.sheet_digest_sha256 = digest(
        canonical(sheet_payload(db, sample_sheet))
    )
    evidence = add_text_file(
        db,
        objects,
        teacher_user,
        "minh-chung-phuc-khao-demo.txt",
        "Minh chứng giả lập. Câu 3: kiểm tra lại cách cộng điểm rubric.\n",
    )
    appeal_id = m.uid()
    audit_id = audit(
        db,
        None,
        "SHOWCASE_IMPORT",
        "grade_appeals",
        appeal_id,
        {"synthetic": True, "status": "PENDING_APPROVAL"},
    )
    db.add(
        m.GradeAppeals(
            id=appeal_id,
            appeal_code=f"GA-{today.year}-DEMO01",
            exam_grade_id=sample_grade.id,
            grade_sheet_id=sample_sheet.id,
            student_id=first.id,
            score_component="FINAL_EXAM",
            old_score=sample_grade.final_exam_score,
            proposed_new_score=Decimal("8.5"),
            reason="Đối chiếu lại phần cộng điểm câu 3. Hồ sơ giả lập để thử Maker–Checker.",
            evidence_file_uri=evidence.id,
            maker_id=teacher_user.id,
            maker_s3_sig=DEMO_IMPORT_SIGNATURE,
            worm_audit_id=audit_id,
        )
    )

    material = add_text_file(
        db,
        objects,
        teacher_user,
        "phieu-hoc-tap-parabol.txt",
        "Phiếu học tập lớp 10A1\nBài 1: Tìm đỉnh và trục đối xứng của y = x² - 4x + 3.\n",
    )
    db.add(
        m.LearningMaterials(
            class_id=classroom.id,
            subject_id=subject.id,
            uploaded_by_teacher_id=teacher.id,
            title="Phiếu học tập: Đồ thị hàm số bậc hai",
            file_storage_uri=material.id,
            file_sha256=material.sha256,
            mime_type=material.mime_type,
            is_vector_indexed=False,
        )
    )
    late_assignment = m.Assignments(
        teaching_assignment_id=slot.id,
        class_id=classroom.id,
        subject_id=subject.id,
        teacher_id=teacher.id,
        title="Luyện tập parabol: mẫu nộp muộn",
        instructions="Giải bài 1–3. Nộp tệp PDF hoặc văn bản.",
        deadline=current - timedelta(days=1),
        late_close_at=current + timedelta(days=2),
        max_attempts=2,
        penalty_rate=Decimal("10"),
    )
    db.add(late_assignment)
    db.flush()
    submission = add_text_file(
        db,
        objects,
        student_user,
        "bai-lam-parabol-demo.txt",
        "Hoàn thành bình phương: y = (x - 2)² - 1. Đỉnh I(2; -1).\n",
    )
    db.add(
        m.AssignmentSubmissions(
            assignment_id=late_assignment.id,
            student_id=first.id,
            attempt_number=1,
            file_url=submission.id,
            file_hash=submission.sha256,
            submitted_at=late_assignment.deadline + timedelta(minutes=90),
            is_late=True,
            late_minutes=90,
            penalty_percent=Decimal("10"),
            raw_score=Decimal("9"),
            final_score=Decimal("8.10"),
            teacher_feedback="Lời giải đúng. Trừ 10% do nộp trễ.",
            graded_by=teacher.id,
            graded_at=current,
        )
    )

    db.add_all(
        [
            m.StudentLeaveRequests(
                student_id=first.id,
                class_id=classroom.id,
                from_date=today + timedelta(days=3),
                to_date=today + timedelta(days=3),
                reason="Vắng một buổi vì việc gia đình (demo).",
                homeroom_teacher_id=teacher.id,
                status="PENDING",
            ),
            m.ConductAndContactBooks(
                student_id=first.id,
                class_id=classroom.id,
                semester_id=semester.id,
                conduct_grade="TOT",
                homeroom_comment="Chuẩn bị bài đầy đủ, hợp tác tốt trong thảo luận.",
                evaluated_by=teacher.id,
            ),
            m.TeacherStudentQa(
                class_id=classroom.id,
                subject_id=subject.id,
                student_id=first.id,
                teacher_id=teacher.id,
                question_title="Cách tìm trục đối xứng",
                question_body="Vì sao trục đối xứng đi qua đỉnh parabol?",
                answer_body="Hai nhánh đối xứng qua đường thẳng x = -b/(2a).",
                status="TEACHER_VERIFIED",
                answered_at=current,
            ),
            m.TuitionInvoices(
                invoice_code=f"HP-{today.year}-DEMO01",
                student_id=first.id,
                academic_year_id=year.id,
                semester_id=semester.id,
                total_amount=Decimal("750000"),
                remaining_debt=Decimal("750000"),
                due_date=today + timedelta(days=20),
                status="UNPAID",
            ),
            m.SchoolAnnouncementsFeedbacks(
                record_type="SCHOOL_ANNOUNCEMENT",
                status="PUBLISHED",
                title="Lịch sinh hoạt đầu tuần (demo)",
                content="Lớp 10A1 tập trung tại phòng A101. Đây là thông báo kiểm thử nội bộ.",
                created_by_user_id=board_user.id,
            ),
            m.SchoolAnnouncementsFeedbacks(
                record_type="FEEDBACK_COMPLAINT",
                status="PENDING_REVIEW",
                title="Đề xuất thay bút bảng (demo)",
                content="Phòng A101 cần bổ sung bút bảng xanh và khăn lau.",
                created_by_user_id=student_user.id,
            ),
            m.FacilityBudgetRequests(
                academic_year_id=year.id,
                department_name=teacher.department_name,
                title="Bổ sung bộ thước vẽ hình cho lớp 10A1 (demo)",
                estimated_cost=Decimal("350000"),
                requested_by=teacher_user.id,
                status="PENDING",
            ),
        ]
    )
    audit(
        db,
        None,
        "SHOWCASE_IMPORT",
        "academic_years",
        year.id,
        {"synthetic": True, "classes": 2, "students": 2},
    )
