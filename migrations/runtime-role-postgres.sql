-- Run as the database owner after creating a dedicated LOGIN role authshield_app.
GRANT USAGE ON SCHEMA public TO authshield_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authshield_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authshield_app;

GRANT INSERT, UPDATE ON users, user_roles, auth_sessions, step_up_challenges,
    security_state, academic_years, semesters, grade_levels, subjects, grading_policies,
    teacher_profiles, student_profiles, classes, class_enrollments, teaching_assignments,
    class_logbooks, period_attendances, student_leave_requests, conduct_and_contact_books,
    exam_grade_sheets, exam_grades, grade_appeals, learning_materials, assignments,
    assignment_submissions, teacher_student_qa, tuition_invoices, facility_budget_requests,
    school_announcements_feedbacks, ai_agent_interaction_logs TO authshield_app;
GRANT INSERT ON workspace_switch_logs, stored_files, audit_logs TO authshield_app;
GRANT INSERT, DELETE ON ai_knowledge_chunks TO authshield_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM authshield_app;
