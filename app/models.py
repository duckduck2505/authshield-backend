# Generated from the supplied DBML; reviewed constraints below.
from uuid import uuid4
from sqlalchemy import (
    Column,
    String,
    Text,
    Integer,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Numeric,
    JSON,
    Uuid,
    LargeBinary,
    ForeignKey,
    UniqueConstraint,
    CheckConstraint,
)
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects.postgresql import INET, JSONB
from .db import Base, now


DB_UUID = String(36).with_variant(Uuid(as_uuid=False), "postgresql")
DB_JSON = JSON().with_variant(JSONB(), "postgresql")
DB_INET = String(45).with_variant(INET(), "postgresql")


def uid():
    return str(uuid4())


class Users(Base):
    __tablename__ = "users"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    username = Column(String(64), unique=True, nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    phone_number = Column(String(32), nullable=True)
    vneid_identifier = Column(String(64), unique=True, nullable=True)
    password_hash = Column(String(512), nullable=False)
    must_change_password = Column(Boolean, nullable=False, default=False)
    totp_secret_enc = Column(LargeBinary, nullable=True)
    fido2_public_key = Column(Text, nullable=True)
    hsm_key_alias = Column(String(128), nullable=True)
    account_status = Column(String(24), nullable=False, default="ACTIVE")
    failed_login_count = Column(Integer, nullable=False, default=0)
    locked_until = Column(DateTime(timezone=True), nullable=True)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_by = Column(DB_UUID, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now)


class Roles(Base):
    __tablename__ = "roles"
    code = Column(String(32), primary_key=True, nullable=False)
    name = Column(String(128), nullable=False)
    default_workspace = Column(String(32), nullable=False)
    min_acr_level = Column(String(8), nullable=False, default="S1")
    description = Column(Text, nullable=False)


class UserRoles(Base):
    __tablename__ = "user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role_code"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    role_code = Column(String(32), ForeignKey("roles.code"), nullable=False)
    is_primary_role = Column(Boolean, nullable=False, default=False)
    assigned_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    assigned_s3_sig = Column(Text, nullable=False)
    valid_from = Column(DateTime(timezone=True), nullable=False, default=now)
    valid_until = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)


class AuthSessions(Base):
    __tablename__ = "auth_sessions"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    access_token_jti = Column(String(64), unique=True, nullable=False)
    refresh_token_hash = Column(String(128), unique=True, nullable=False)
    granted_roles_json = Column(DB_JSON, nullable=False)
    active_scope = Column(String(32), nullable=False)
    current_acr = Column(String(8), nullable=False, default="S1")
    step_up_s3_expires_at = Column(DateTime(timezone=True), nullable=True)
    channel_type = Column(String(24), nullable=False, default="WEB_PORTAL")
    client_ip = Column(DB_INET, nullable=False)
    user_agent = Column(String(512), nullable=True)
    is_revoked = Column(Boolean, nullable=False, default=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class WorkspaceSwitchLogs(Base):
    __tablename__ = "workspace_switch_logs"
    id = Column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, nullable=False
    )
    session_id = Column(DB_UUID, ForeignKey("auth_sessions.id"), nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    from_workspace = Column(String(32), nullable=False)
    to_workspace = Column(String(32), nullable=False)
    issued_context_token_jti = Column(String(64), nullable=False)
    switched_at = Column(DateTime(timezone=True), nullable=False, default=now)


class StepUpChallenges(Base):
    __tablename__ = "step_up_challenges"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    session_id = Column(DB_UUID, ForeignKey("auth_sessions.id"), nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    target_acr = Column(String(8), nullable=False)
    method = Column(String(32), nullable=False)
    action_context = Column(String(64), nullable=False)
    payload_digest_sha256 = Column(String(64), nullable=True)
    otp_or_challenge_hash = Column(String(128), nullable=False)
    digital_signature_s3 = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="PENDING")
    expires_at = Column(DateTime(timezone=True), nullable=False)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class ExternalIntegrations(Base):
    __tablename__ = "external_integrations"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    provider_type = Column(String(32), nullable=False)
    provider_name = Column(String(128), nullable=False)
    endpoint_url = Column(String(512), nullable=False)
    client_id = Column(String(128), nullable=False)
    secret_key_enc = Column(LargeBinary, nullable=False)
    is_enabled = Column(Boolean, nullable=False, default=True)
    updated_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now)


class AuditLogs(Base):
    __tablename__ = "audit_logs"
    id = Column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, nullable=False
    )
    actor_user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    actor_role = Column(String(32), nullable=False)
    acr_level = Column(String(8), nullable=False)
    subsystem_code = Column(String(16), nullable=False)
    use_case_code = Column(String(32), nullable=False)
    action_type = Column(String(64), nullable=False)
    target_table = Column(String(64), nullable=False)
    target_record_id = Column(String(128), nullable=False)
    before_state_json = Column(DB_JSON, nullable=True)
    after_state_json = Column(DB_JSON, nullable=True)
    digital_signatures_json = Column(DB_JSON, nullable=True)
    client_ip = Column(DB_INET, nullable=False)
    prev_hmac_hash = Column(String(64), nullable=False)
    entry_hmac_hash = Column(String(64), unique=True, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class AcademicYears(Base):
    __tablename__ = "academic_years"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    code = Column(String(16), unique=True, nullable=False)
    name = Column(String(128), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    year_lock_deadline = Column(DateTime(timezone=True), nullable=False)
    status = Column(String(20), nullable=False, default="ACTIVE")
    created_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class Semesters(Base):
    __tablename__ = "semesters"
    __table_args__ = (UniqueConstraint("academic_year_id", "semester_no"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    semester_no = Column(Integer, nullable=False)
    name = Column(String(64), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    grade_entry_deadline = Column(DateTime(timezone=True), nullable=False)
    is_locked = Column(Boolean, nullable=False, default=False)


class GradeLevels(Base):
    __tablename__ = "grade_levels"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    code = Column(String(16), unique=True, nullable=False)
    name = Column(String(64), nullable=False)
    level_order = Column(Integer, nullable=False)


class Subjects(Base):
    __tablename__ = "subjects"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    moet_subject_code = Column(String(32), unique=True, nullable=False)
    name = Column(String(128), nullable=False)
    is_graded_numeric = Column(Boolean, nullable=False, default=True)
    semester_weight_1 = Column(Numeric(3, 1), nullable=False, default=1.0)
    semester_weight_2 = Column(Numeric(3, 1), nullable=False, default=2.0)


class GradingPolicies(Base):
    __tablename__ = "grading_policies"
    __table_args__ = (UniqueConstraint("academic_year_id", "grade_level_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    grade_level_id = Column(DB_UUID, ForeignKey("grade_levels.id"), nullable=False)
    oral_weight = Column(Integer, nullable=False, default=1)
    quiz_15m_weight = Column(Integer, nullable=False, default=1)
    period_45m_weight = Column(Integer, nullable=False, default=2)
    final_exam_weight = Column(Integer, nullable=False, default=3)
    min_pass_gpa = Column(Numeric(4, 2), nullable=False, default=5.00)
    late_submission_default_penalty = Column(
        Numeric(5, 2), nullable=False, default=10.00
    )
    updated_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now)


class BatchImportExportJobs(Base):
    __tablename__ = "batch_import_export_jobs"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    job_type = Column(String(32), nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=True)
    storage_file_uri = Column(String(512), nullable=False)
    file_sha256 = Column(String(64), nullable=False)
    total_records = Column(Integer, nullable=False, default=0)
    success_records = Column(Integer, nullable=False, default=0)
    error_log_json = Column(DB_JSON, nullable=True)
    executed_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    status = Column(String(20), nullable=False, default="COMPLETED")
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class TeacherProfiles(Base):
    __tablename__ = "teacher_profiles"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), unique=True, nullable=False)
    teacher_code = Column(String(32), unique=True, nullable=False)
    moet_teacher_id = Column(String(64), unique=True, nullable=True)
    full_name = Column(String(255), nullable=False)
    department_name = Column(String(128), nullable=False)
    teacher_type = Column(String(24), nullable=False, default="REGULAR")
    contract_start_date = Column(Date, nullable=True)
    contract_end_date = Column(Date, nullable=True)
    can_view_internal_council_docs = Column(Boolean, nullable=False, default=True)
    annual_evaluation_rating = Column(String(32), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class StudentProfiles(Base):
    __tablename__ = "student_profiles"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), unique=True, nullable=False)
    student_code = Column(String(32), unique=True, nullable=False)
    moet_student_id = Column(String(64), unique=True, nullable=True)
    full_name = Column(String(255), nullable=False)
    date_of_birth = Column(Date, nullable=False)
    gender = Column(String(16), nullable=False)
    parent_full_name = Column(String(255), nullable=False)
    parent_phone_enc = Column(LargeBinary, nullable=False)
    address_masked = Column(String(512), nullable=True)
    enrollment_status = Column(String(24), nullable=False, default="STUDYING")
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class Classes(Base):
    __tablename__ = "classes"
    __table_args__ = (UniqueConstraint("academic_year_id", "class_code"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    grade_level_id = Column(DB_UUID, ForeignKey("grade_levels.id"), nullable=False)
    class_code = Column(String(32), nullable=False)
    class_name = Column(String(64), nullable=False)
    homeroom_teacher_id = Column(
        DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False
    )
    room_number = Column(String(32), nullable=True)
    max_capacity = Column(Integer, nullable=False, default=45)


class ClassEnrollments(Base):
    __tablename__ = "class_enrollments"
    __table_args__ = (UniqueConstraint("class_id", "student_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    roll_number = Column(Integer, nullable=False)
    status = Column(String(20), nullable=False, default="ACTIVE")


class TeachingAssignments(Base):
    __tablename__ = "teaching_assignments"
    __table_args__ = (
        UniqueConstraint(
            "semester_id",
            "class_id",
            "subject_id",
            "teacher_id",
            "day_of_week",
            "period_slot",
        ),
    )
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    semester_id = Column(DB_UUID, ForeignKey("semesters.id"), nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    subject_id = Column(DB_UUID, ForeignKey("subjects.id"), nullable=False)
    teacher_id = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False)
    day_of_week = Column(Integer, nullable=False)
    period_slot = Column(Integer, nullable=False)
    approval_status = Column(String(20), nullable=False, default="APPROVED")
    approved_by = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)


class ClassLogbooks(Base):
    __tablename__ = "class_logbooks"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    teaching_assignment_id = Column(
        DB_UUID, ForeignKey("teaching_assignments.id"), nullable=False
    )
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    teacher_id = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False)
    teaching_date = Column(Date, nullable=False)
    period_slot = Column(Integer, nullable=False)
    lesson_topic = Column(String(255), nullable=False)
    teacher_remarks = Column(Text, nullable=False)
    period_rating = Column(String(8), nullable=False, default="A")
    signed_by_teacher_at = Column(DateTime(timezone=True), nullable=False, default=now)


class PeriodAttendances(Base):
    __tablename__ = "period_attendances"
    __table_args__ = (UniqueConstraint("logbook_id", "student_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    logbook_id = Column(DB_UUID, ForeignKey("class_logbooks.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    attendance_status = Column(String(20), nullable=False, default="PRESENT")
    note = Column(String(255), nullable=True)
    recorded_by = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=now)


class StudentLeaveRequests(Base):
    __tablename__ = "student_leave_requests"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    from_date = Column(Date, nullable=False)
    to_date = Column(Date, nullable=False)
    reason = Column(Text, nullable=False)
    attachment_uri = Column(String(512), nullable=True)
    homeroom_teacher_id = Column(
        DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False
    )
    status = Column(String(20), nullable=False, default="PENDING")
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class ConductAndContactBooks(Base):
    __tablename__ = "conduct_and_contact_books"
    __table_args__ = (UniqueConstraint("student_id", "semester_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    semester_id = Column(DB_UUID, ForeignKey("semesters.id"), nullable=False)
    conduct_grade = Column(String(16), nullable=False)
    ai_draft_comment = Column(Text, nullable=True)
    homeroom_comment = Column(Text, nullable=False)
    contact_book_pdf_uri = Column(String(512), nullable=True)
    is_sent_to_parent = Column(Boolean, nullable=False, default=False)
    sent_via_channel = Column(String(32), nullable=True)
    evaluated_by = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now)


class ExamGradeSheets(Base):
    __tablename__ = "exam_grade_sheets"
    __table_args__ = (UniqueConstraint("semester_id", "class_id", "subject_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    semester_id = Column(DB_UUID, ForeignKey("semesters.id"), nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    subject_id = Column(DB_UUID, ForeignKey("subjects.id"), nullable=False)
    assigned_teacher_id = Column(
        DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False
    )
    sheet_status = Column(String(24), nullable=False, default="DRAFT")
    sheet_digest_sha256 = Column(String(64), nullable=True)
    teacher_s3_sig = Column(Text, nullable=True)
    teacher_locked_at = Column(DateTime(timezone=True), nullable=True)
    board_approver_id = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    board_s3_sig = Column(Text, nullable=True)
    board_signed_at = Column(DateTime(timezone=True), nullable=True)
    unlock_window_expires_at = Column(DateTime(timezone=True), nullable=True)


class ExamGrades(Base):
    __tablename__ = "exam_grades"
    __table_args__ = (
        UniqueConstraint("grade_sheet_id", "student_id"),
        CheckConstraint(
            "final_exam_score IS NULL OR (final_exam_score >= 0 AND final_exam_score <= 10)"
        ),
    )
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    grade_sheet_id = Column(DB_UUID, ForeignKey("exam_grade_sheets.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    oral_scores_json = Column(DB_JSON, nullable=False, default=list)
    quiz_15m_scores_json = Column(DB_JSON, nullable=False, default=list)
    period_45m_scores_json = Column(DB_JSON, nullable=False, default=list)
    final_exam_score = Column(Numeric(4, 2), nullable=True)
    semester_average = Column(Numeric(4, 2), nullable=True)
    status = Column(String(24), nullable=False, default="DRAFT")
    unlock_expires_at = Column(DateTime(timezone=True), nullable=True)
    last_modified_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=now)


class GradeAppeals(Base):
    __tablename__ = "grade_appeals"
    __table_args__ = (CheckConstraint("maker_id <> checker_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    appeal_code = Column(String(32), unique=True, nullable=False)
    exam_grade_id = Column(DB_UUID, ForeignKey("exam_grades.id"), nullable=False)
    grade_sheet_id = Column(DB_UUID, ForeignKey("exam_grade_sheets.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    score_component = Column(String(32), nullable=False)
    old_score = Column(Numeric(4, 2), nullable=False)
    proposed_new_score = Column(Numeric(4, 2), nullable=False)
    reason = Column(Text, nullable=False)
    evidence_file_uri = Column(String(512), nullable=False)
    ai_ocr_verification_json = Column(DB_JSON, nullable=True)
    maker_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    maker_s3_sig = Column(Text, nullable=False)
    checker_id = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    checker_s3_sig = Column(Text, nullable=True)
    status = Column(String(24), nullable=False, default="PENDING_APPROVAL")
    approved_at = Column(DateTime(timezone=True), nullable=True)
    unlock_window_hours = Column(Integer, nullable=False, default=24)
    worm_audit_id = Column(BigInteger, ForeignKey("audit_logs.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class DigitalTranscriptsDiplomas(Base):
    __tablename__ = "digital_transcripts_diplomas"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    document_type = Column(String(32), nullable=False)
    serial_number = Column(String(64), unique=True, nullable=False)
    gpa_year = Column(Numeric(4, 2), nullable=False)
    academic_classification = Column(String(32), nullable=False)
    conduct_classification = Column(String(32), nullable=False)
    pdf_storage_uri = Column(String(512), nullable=False)
    document_sha256 = Column(String(64), unique=True, nullable=False)
    principal_signer_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    principal_s3_signature = Column(Text, nullable=False)
    moet_sync_status = Column(String(24), nullable=False, default="PENDING")
    worm_audit_id = Column(BigInteger, ForeignKey("audit_logs.id"), nullable=False)
    signed_at = Column(DateTime(timezone=True), nullable=False, default=now)


class LearningMaterials(Base):
    __tablename__ = "learning_materials"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=True)
    subject_id = Column(DB_UUID, ForeignKey("subjects.id"), nullable=False)
    uploaded_by_teacher_id = Column(
        DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False
    )
    title = Column(String(255), nullable=False)
    visibility_scope = Column(String(32), nullable=False, default="CLASS_STUDENTS")
    file_storage_uri = Column(String(512), nullable=False)
    file_sha256 = Column(String(64), nullable=False)
    mime_type = Column(String(128), nullable=False)
    is_vector_indexed = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class Assignments(Base):
    __tablename__ = "assignments"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    teaching_assignment_id = Column(
        DB_UUID, ForeignKey("teaching_assignments.id"), nullable=False
    )
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    subject_id = Column(DB_UUID, ForeignKey("subjects.id"), nullable=False)
    teacher_id = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=False)
    title = Column(String(255), nullable=False)
    instructions = Column(Text, nullable=False)
    assignment_type = Column(String(24), nullable=False, default="HOMEWORK_FILE")
    deadline = Column(DateTime(timezone=True), nullable=False)
    late_close_at = Column(DateTime(timezone=True), nullable=False)
    max_attempts = Column(Integer, nullable=False, default=3)
    penalty_rate = Column(Numeric(5, 2), nullable=False, default=10.00)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class AssignmentSubmissions(Base):
    __tablename__ = "assignment_submissions"
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_id", "attempt_number"),
        CheckConstraint("penalty_percent >= 0 AND penalty_percent <= 100"),
    )
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    assignment_id = Column(DB_UUID, ForeignKey("assignments.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    attempt_number = Column(Integer, nullable=False, default=1)
    file_url = Column(String(512), nullable=False)
    file_hash = Column(String(64), nullable=False)
    submitted_at = Column(DateTime(timezone=True), nullable=False, default=now)
    is_late = Column(Boolean, nullable=False, default=False)
    late_minutes = Column(Integer, nullable=False, default=0)
    penalty_percent = Column(Numeric(5, 2), nullable=False, default=0.00)
    ai_suggested_score = Column(Numeric(4, 2), nullable=True)
    ai_suggested_feedback = Column(Text, nullable=True)
    raw_score = Column(Numeric(4, 2), nullable=True)
    final_score = Column(Numeric(4, 2), nullable=True)
    teacher_feedback = Column(Text, nullable=True)
    graded_by = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=True)
    graded_at = Column(DateTime(timezone=True), nullable=True)


class TeacherStudentQa(Base):
    __tablename__ = "teacher_student_qa"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=False)
    subject_id = Column(DB_UUID, ForeignKey("subjects.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    teacher_id = Column(DB_UUID, ForeignKey("teacher_profiles.id"), nullable=True)
    question_title = Column(String(255), nullable=False)
    question_body = Column(Text, nullable=False)
    ai_tutor_draft_answer = Column(Text, nullable=True)
    answer_body = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="OPEN")
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)
    answered_at = Column(DateTime(timezone=True), nullable=True)


class TuitionInvoices(Base):
    __tablename__ = "tuition_invoices"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    invoice_code = Column(String(32), unique=True, nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    semester_id = Column(DB_UUID, ForeignKey("semesters.id"), nullable=False)
    total_amount = Column(Numeric(14, 2), nullable=False)
    paid_amount = Column(Numeric(14, 2), nullable=False, default=0.00)
    remaining_debt = Column(Numeric(14, 2), nullable=False)
    due_date = Column(Date, nullable=False)
    status = Column(String(20), nullable=False, default="UNPAID")
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class TuitionPayments(Base):
    __tablename__ = "tuition_payments"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    invoice_id = Column(DB_UUID, ForeignKey("tuition_invoices.id"), nullable=False)
    student_id = Column(DB_UUID, ForeignKey("student_profiles.id"), nullable=False)
    payment_gateway = Column(String(24), nullable=False)
    gateway_tx_ref = Column(String(128), unique=True, nullable=False)
    amount_paid = Column(Numeric(14, 2), nullable=False)
    webhook_hmac_sha256 = Column(String(64), nullable=False)
    e_receipt_number = Column(String(64), unique=True, nullable=True)
    e_receipt_pdf_uri = Column(String(512), nullable=True)
    authenticated_session_id = Column(
        DB_UUID, ForeignKey("auth_sessions.id"), nullable=False
    )
    payment_status = Column(String(20), nullable=False, default="SUCCESS")
    paid_at = Column(DateTime(timezone=True), nullable=False, default=now)


class FacilityBudgetRequests(Base):
    __tablename__ = "facility_budget_requests"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    department_name = Column(String(128), nullable=False)
    title = Column(String(255), nullable=False)
    estimated_cost = Column(Numeric(14, 2), nullable=False)
    attachment_uri = Column(String(512), nullable=True)
    requested_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    approved_by_board_id = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    status = Column(String(20), nullable=False, default="PENDING")
    decided_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class SchoolAnnouncementsFeedbacks(Base):
    __tablename__ = "school_announcements_feedbacks"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    record_type = Column(String(24), nullable=False)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    created_by_user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    assigned_board_leader_id = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    resolution_directive = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="PUBLISHED")
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class MoetSyncReports(Base):
    __tablename__ = "moet_sync_reports"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    academic_year_id = Column(DB_UUID, ForeignKey("academic_years.id"), nullable=False)
    semester_id = Column(DB_UUID, ForeignKey("semesters.id"), nullable=True)
    report_type = Column(String(64), nullable=False)
    payload_xml_json_uri = Column(String(512), nullable=False)
    payload_sha256 = Column(String(64), nullable=False)
    approved_by_board_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    moet_response_code = Column(String(64), nullable=True)
    sync_status = Column(String(24), nullable=False, default="SYNCED")
    synced_at = Column(DateTime(timezone=True), nullable=False, default=now)


class AiKnowledgeChunks(Base):
    __tablename__ = "ai_knowledge_chunks"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    source_table = Column(String(64), nullable=False)
    source_record_id = Column(DB_UUID, nullable=False)
    class_id = Column(DB_UUID, ForeignKey("classes.id"), nullable=True)
    subject_id = Column(DB_UUID, ForeignKey("subjects.id"), nullable=True)
    visibility_scope = Column(String(32), nullable=False, default="CLASS_STUDENTS")
    chunk_text_anonymized = Column(Text, nullable=False)
    embedding_model = Column(String(64), nullable=False, default="BAAI/bge-m3")
    embedding_vector = Column(
        Vector(1024).with_variant(Text(), "sqlite").with_variant(Text(), "mysql"),
        nullable=True,
    )
    chunk_sha256 = Column(String(64), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class AiTrainingDatasets(Base):
    __tablename__ = "ai_training_datasets"
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    dataset_code = Column(String(64), unique=True, nullable=False)
    target_agent_type = Column(String(32), nullable=False)
    source_query_filter_json = Column(DB_JSON, nullable=False)
    total_samples = Column(Integer, nullable=False, default=0)
    pii_scrubbed_verified = Column(Boolean, nullable=False, default=False)
    minio_dataset_uri = Column(String(512), nullable=False)
    dataset_sha256 = Column(String(64), unique=True, nullable=False)
    created_by = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class AiLocalModels(Base):
    __tablename__ = "ai_local_models"
    __table_args__ = (CheckConstraint("trained_by_maker_id <> approved_by_checker_id"),)
    id = Column(DB_UUID, primary_key=True, default=uid, nullable=False)
    model_code = Column(String(64), unique=True, nullable=False)
    base_model_name = Column(String(128), nullable=False)
    serving_engine = Column(String(32), nullable=False, default="OLLAMA_LOCAL")
    target_agent_type = Column(String(32), nullable=False)
    training_dataset_id = Column(
        DB_UUID, ForeignKey("ai_training_datasets.id"), nullable=False
    )
    hyperparameters_json = Column(DB_JSON, nullable=False)
    eval_metrics_json = Column(DB_JSON, nullable=False)
    minio_weights_uri = Column(String(512), nullable=False)
    weights_sha256 = Column(String(64), unique=True, nullable=False)
    model_status = Column(String(32), nullable=False, default="TRAINING")
    trained_by_maker_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    approved_by_checker_id = Column(DB_UUID, ForeignKey("users.id"), nullable=True)
    checker_s3_sig = Column(Text, nullable=True)
    worm_audit_id = Column(BigInteger, ForeignKey("audit_logs.id"), nullable=False)
    trained_at = Column(DateTime(timezone=True), nullable=False, default=now)
    activated_at = Column(DateTime(timezone=True), nullable=True)


class AiAgentInteractionLogs(Base):
    __tablename__ = "ai_agent_interaction_logs"
    id = Column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, nullable=False
    )
    session_id = Column(DB_UUID, ForeignKey("auth_sessions.id"), nullable=False)
    user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    active_scope = Column(String(32), nullable=False)
    agent_type = Column(String(32), nullable=False)
    local_model_id = Column(DB_UUID, ForeignKey("ai_local_models.id"), nullable=True)
    prompt_masked = Column(Text, nullable=False)
    rag_chunk_ids_json = Column(DB_JSON, nullable=True)
    response_text = Column(Text, nullable=False)
    latency_ms = Column(Integer, nullable=False)
    user_feedback_rating = Column(Integer, nullable=True)
    teacher_corrected_output = Column(Text, nullable=True)
    is_exported_for_training = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class SecurityState(Base):
    __tablename__ = "security_state"
    user_id = Column(DB_UUID, ForeignKey("users.id"), primary_key=True)
    last_totp_counter = Column(BigInteger, nullable=False, default=-1)
    pending_totp_enc = Column(LargeBinary)
    totp_failures = Column(Integer, nullable=False, default=0)
    totp_locked_until = Column(DateTime(timezone=True))


class StoredFile(Base):
    __tablename__ = "stored_files"
    id = Column(DB_UUID, primary_key=True, default=uid)
    owner_user_id = Column(DB_UUID, ForeignKey("users.id"), nullable=False)
    object_key = Column(String(512), nullable=False, unique=True)
    filename = Column(String(255), nullable=False)
    mime_type = Column(String(128), nullable=False)
    sha256 = Column(String(64), nullable=False)
    size = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), default=now, nullable=False)
