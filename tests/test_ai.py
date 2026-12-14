from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import SecretStr, ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import ai, models as m


def chunk(
    visibility, content, class_id=None, subject_id=None, source="learning_materials"
):
    return m.AiKnowledgeChunks(
        id=str(uuid4()),
        source_table=source,
        source_record_id=str(uuid4()),
        class_id=class_id,
        subject_id=subject_id,
        visibility_scope=visibility,
        chunk_text_anonymized=content,
        embedding_vector="[]",
        chunk_sha256="0" * 64,
    )


def test_retrieval_filters_student_and_visiting_teacher():
    engine = create_engine("sqlite://")
    m.Base.metadata.create_all(engine)
    class_id, other_class, subject, other_subject = [str(uuid4()) for _ in range(4)]
    teacher_user_id, student_user_id, student_id, teacher_id = [
        str(uuid4()) for _ in range(4)
    ]
    prompt = ai.AssistRequest(prompt="fraction")
    with Session(engine) as db:
        db.add_all(
            [
                m.TeacherProfiles(
                    id=teacher_id,
                    user_id=teacher_user_id,
                    full_name="Visitor",
                    teacher_code="T1",
                    department_name="Math",
                    teacher_type="VISITING",
                    can_view_internal_council_docs=True,
                ),
                m.StudentProfiles(
                    id=student_id,
                    user_id=student_user_id,
                    full_name="Student",
                    student_code="S1",
                    date_of_birth=ai.now().date(),
                    gender="X",
                    parent_full_name="Parent",
                    parent_phone_enc=b"",
                ),
                m.ClassEnrollments(
                    class_id=class_id,
                    student_id=student_id,
                    academic_year_id=str(uuid4()),
                    roll_number=1,
                    status="ACTIVE",
                ),
                m.TeachingAssignments(
                    academic_year_id=str(uuid4()),
                    semester_id=str(uuid4()),
                    class_id=class_id,
                    subject_id=subject,
                    teacher_id=teacher_id,
                    day_of_week=2,
                    period_slot=1,
                    approval_status="APPROVED",
                ),
                m.TeachingAssignments(
                    academic_year_id=str(uuid4()),
                    semester_id=str(uuid4()),
                    class_id=other_class,
                    subject_id=subject,
                    teacher_id=teacher_id,
                    day_of_week=2,
                    period_slot=2,
                    approval_status="DRAFT",
                ),
                chunk("PUBLIC_SCHOOL", "fraction public"),
                chunk("CLASS_STUDENTS", "fraction enrolled", class_id, subject),
                chunk(
                    "CLASS_STUDENTS", "fraction other subject", class_id, other_subject
                ),
                chunk("CLASS_STUDENTS", "fraction other class", other_class, subject),
                chunk("INTERNAL_COUNCIL_ONLY", "fraction internal", class_id, subject),
                chunk(
                    "CLASS_STUDENTS",
                    "fraction personal answer",
                    class_id,
                    subject,
                    source="teacher_student_qa",
                ),
            ]
        )
        db.flush()
        student = SimpleNamespace(
            scope="STUDENT", user=SimpleNamespace(id=student_user_id)
        )
        teacher = SimpleNamespace(
            scope="TEACHER", user=SimpleNamespace(id=teacher_user_id)
        )
        assert {
            item.chunk_text_anonymized for item in ai.retrieve(db, student, prompt)
        } == {
            "fraction public",
            "fraction enrolled",
            "fraction other subject",
        }
        assert {
            item.chunk_text_anonymized for item in ai.retrieve(db, teacher, prompt)
        } == {
            "fraction public",
            "fraction enrolled",
        }


def test_cloud_assist_never_sends_user_text_or_retrieves_records(monkeypatch):
    config = SimpleNamespace(
        ai_provider="openai-compatible",
        ai_allow_cloud=True,
        ai_base_url="https://api.example.invalid/v1",
        ai_api_key=SecretStr("test-key"),
    )
    monkeypatch.setattr(ai, "settings", lambda: config)
    monkeypatch.setattr(ai, "check_budget", lambda db, actor: None)
    monkeypatch.setattr(
        ai, "retrieve", lambda *_: pytest.fail("Cloud must not retrieve school records")
    )
    monkeypatch.setattr(ai, "audit", lambda *_: None)
    seen = []

    def model(_, messages):
        seen.extend(messages)
        return "Giải thích phân số"

    class Database:
        def add(self, row):
            row.id = 1
            self.row = row

        def flush(self):
            pass

    monkeypatch.setattr(ai, "complete", model)
    db = Database()
    actor = SimpleNamespace(
        scope="STUDENT",
        user=SimpleNamespace(id="s1"),
        session=SimpleNamespace(id="session"),
    )
    with pytest.raises(HTTPException, match="predefined educational topics"):
        ai.assist_user(ai.AssistRequest(prompt="Private student ID here"), actor, db)
    assert seen == []
    result = ai.assist_user(ai.AssistRequest(topic="math", task="explain"), actor, db)
    assert (
        seen[1]["content"]
        == "Hãy giải thích một khái niệm nền tảng bằng ví dụ cho học sinh trung học về toán học."
    )
    assert result["source_ids"] == []
    assert db.row.prompt_masked == db.row.response_text == "[NOT_RETAINED]"
    with pytest.raises(ValidationError):
        ai.AssistRequest(topic="math", task="practice", class_id=uuid4())


def test_provider_blocks_nonlocal_and_requires_cloud_credentials():
    with pytest.raises(HTTPException, match="local provider address"):
        ai.completion_endpoint(
            SimpleNamespace(
                ai_provider="local", ai_base_url="https://public.example.com/v1"
            )
        )
    with pytest.raises(HTTPException, match="HTTPS and a server-side key"):
        ai.completion_endpoint(
            SimpleNamespace(
                ai_provider="openai-compatible",
                ai_allow_cloud=True,
                ai_base_url="http://api.example.com/v1",
                ai_api_key=SecretStr("test-key"),
            )
        )
    local = SimpleNamespace(ai_provider="local", ai_base_url="http://ollama:11434/v1")
    assert ai.completion_endpoint(local) == "http://ollama:11434/v1/chat/completions"


def test_ocr_rejects_unstructured_or_out_of_range_score():
    assert ai.parse_observed_score('{"score": 8.25}') == ai.Decimal("8.25")
    assert ai.parse_observed_score('{"score": null}') is None
    for response in (
        '{"score": 11}',
        '{"score": true}',
        '{"score": "8.25"}',
        "cannot read",
    ):
        with pytest.raises(HTTPException, match="invalid score format"):
            ai.parse_observed_score(response)
