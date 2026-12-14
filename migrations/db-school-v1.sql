-- AuthShield school_db PostgreSQL 16 baseline, revision 1.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS academic_years (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	code VARCHAR(16) NOT NULL, 
	name VARCHAR(128) NOT NULL, 
	start_date DATE NOT NULL, 
	end_date DATE NOT NULL, 
	year_lock_deadline TIMESTAMP WITH TIME ZONE NOT NULL, 
	status VARCHAR(20) DEFAULT 'ACTIVE' NOT NULL, 
	created_by UUID NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS ai_training_datasets (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	dataset_code VARCHAR(64) NOT NULL, 
	target_agent_type VARCHAR(32) NOT NULL, 
	source_query_filter_json JSONB NOT NULL, 
	total_samples INTEGER DEFAULT 0 NOT NULL, 
	pii_scrubbed_verified BOOLEAN NOT NULL, 
	minio_dataset_uri VARCHAR(512) NOT NULL, 
	dataset_sha256 VARCHAR(64) NOT NULL, 
	created_by UUID NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (dataset_code), 
	UNIQUE (dataset_sha256)
);

CREATE TABLE IF NOT EXISTS grade_levels (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	code VARCHAR(16) NOT NULL, 
	name VARCHAR(64) NOT NULL, 
	level_order INTEGER NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS school_announcements_feedbacks (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	record_type VARCHAR(24) NOT NULL, 
	title VARCHAR(255) NOT NULL, 
	content TEXT NOT NULL, 
	created_by_user_id UUID NOT NULL, 
	assigned_board_leader_id UUID, 
	resolution_directive TEXT, 
	status VARCHAR(20) DEFAULT 'PUBLISHED' NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS stored_files (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	owner_user_id UUID NOT NULL, 
	object_key VARCHAR(512) NOT NULL, 
	filename VARCHAR(255) NOT NULL, 
	mime_type VARCHAR(128) NOT NULL, 
	sha256 VARCHAR(64) NOT NULL, 
	size INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (object_key)
);

CREATE TABLE IF NOT EXISTS student_profiles (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	user_id UUID NOT NULL, 
	student_code VARCHAR(32) NOT NULL, 
	moet_student_id VARCHAR(64), 
	full_name VARCHAR(255) NOT NULL, 
	date_of_birth DATE NOT NULL, 
	gender VARCHAR(16) NOT NULL, 
	parent_full_name VARCHAR(255) NOT NULL, 
	parent_phone_enc BYTEA NOT NULL, 
	address_masked VARCHAR(512), 
	enrollment_status VARCHAR(24) DEFAULT 'STUDYING' NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	UNIQUE (student_code), 
	UNIQUE (moet_student_id)
);

CREATE TABLE IF NOT EXISTS subjects (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	moet_subject_code VARCHAR(32) NOT NULL, 
	name VARCHAR(128) NOT NULL, 
	is_graded_numeric BOOLEAN DEFAULT true NOT NULL, 
	semester_weight_1 NUMERIC(3, 1) DEFAULT 1.0 NOT NULL, 
	semester_weight_2 NUMERIC(3, 1) DEFAULT 2.0 NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (moet_subject_code)
);

CREATE TABLE IF NOT EXISTS teacher_profiles (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	user_id UUID NOT NULL, 
	teacher_code VARCHAR(32) NOT NULL, 
	moet_teacher_id VARCHAR(64), 
	full_name VARCHAR(255) NOT NULL, 
	department_name VARCHAR(128) NOT NULL, 
	teacher_type VARCHAR(24) DEFAULT 'REGULAR' NOT NULL, 
	contract_start_date DATE, 
	contract_end_date DATE, 
	can_view_internal_council_docs BOOLEAN DEFAULT true NOT NULL, 
	annual_evaluation_rating VARCHAR(32), 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	UNIQUE (teacher_code), 
	UNIQUE (moet_teacher_id)
);

CREATE TABLE IF NOT EXISTS ai_local_models (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	model_code VARCHAR(64) NOT NULL, 
	base_model_name VARCHAR(128) NOT NULL, 
	serving_engine VARCHAR(32) DEFAULT 'OLLAMA_LOCAL' NOT NULL, 
	target_agent_type VARCHAR(32) NOT NULL, 
	training_dataset_id UUID NOT NULL, 
	hyperparameters_json JSONB NOT NULL, 
	eval_metrics_json JSONB NOT NULL, 
	minio_weights_uri VARCHAR(512) NOT NULL, 
	weights_sha256 VARCHAR(64) NOT NULL, 
	model_status VARCHAR(32) DEFAULT 'TRAINING' NOT NULL, 
	trained_by_maker_id UUID NOT NULL, 
	approved_by_checker_id UUID, 
	checker_s3_sig TEXT, 
	worm_audit_id BIGINT NOT NULL, 
	trained_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	activated_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	UNIQUE (model_code), 
	UNIQUE (weights_sha256), 
	FOREIGN KEY(training_dataset_id) REFERENCES ai_training_datasets (id), 
	CHECK (trained_by_maker_id <> approved_by_checker_id)
);

CREATE TABLE IF NOT EXISTS batch_import_export_jobs (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	job_type VARCHAR(32) NOT NULL, 
	academic_year_id UUID, 
	storage_file_uri VARCHAR(512) NOT NULL, 
	file_sha256 VARCHAR(64) NOT NULL, 
	total_records INTEGER DEFAULT 0 NOT NULL, 
	success_records INTEGER DEFAULT 0 NOT NULL, 
	error_log_json JSONB, 
	executed_by UUID NOT NULL, 
	status VARCHAR(20) DEFAULT 'COMPLETED' NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS classes (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	academic_year_id UUID NOT NULL, 
	grade_level_id UUID NOT NULL, 
	class_code VARCHAR(32) NOT NULL, 
	class_name VARCHAR(64) NOT NULL, 
	homeroom_teacher_id UUID NOT NULL, 
	room_number VARCHAR(32), 
	max_capacity INTEGER DEFAULT 45 NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(grade_level_id) REFERENCES grade_levels (id), 
	UNIQUE (academic_year_id, class_code), 
	FOREIGN KEY(homeroom_teacher_id) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS digital_transcripts_diplomas (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	student_id UUID NOT NULL, 
	academic_year_id UUID NOT NULL, 
	document_type VARCHAR(32) NOT NULL, 
	serial_number VARCHAR(64) NOT NULL, 
	gpa_year NUMERIC(4, 2) NOT NULL, 
	academic_classification VARCHAR(32) NOT NULL, 
	conduct_classification VARCHAR(32) NOT NULL, 
	pdf_storage_uri VARCHAR(512) NOT NULL, 
	document_sha256 VARCHAR(64) NOT NULL, 
	principal_signer_id UUID NOT NULL, 
	principal_s3_signature TEXT NOT NULL, 
	moet_sync_status VARCHAR(24) DEFAULT 'PENDING' NOT NULL, 
	worm_audit_id BIGINT NOT NULL, 
	signed_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (serial_number), 
	UNIQUE (document_sha256), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS facility_budget_requests (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	academic_year_id UUID NOT NULL, 
	department_name VARCHAR(128) NOT NULL, 
	title VARCHAR(255) NOT NULL, 
	estimated_cost NUMERIC(14, 2) NOT NULL, 
	attachment_uri VARCHAR(512), 
	requested_by UUID NOT NULL, 
	approved_by_board_id UUID, 
	status VARCHAR(20) DEFAULT 'PENDING' NOT NULL, 
	decided_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS grading_policies (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	academic_year_id UUID NOT NULL, 
	grade_level_id UUID NOT NULL, 
	oral_weight INTEGER DEFAULT 1 NOT NULL, 
	quiz_15m_weight INTEGER DEFAULT 1 NOT NULL, 
	period_45m_weight INTEGER DEFAULT 2 NOT NULL, 
	final_exam_weight INTEGER DEFAULT 3 NOT NULL, 
	min_pass_gpa NUMERIC(4, 2) DEFAULT 5.0 NOT NULL, 
	late_submission_default_penalty NUMERIC(5, 2) DEFAULT 10.0 NOT NULL, 
	updated_by UUID NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(grade_level_id) REFERENCES grade_levels (id), 
	UNIQUE (academic_year_id, grade_level_id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS semesters (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	academic_year_id UUID NOT NULL, 
	semester_no INTEGER NOT NULL, 
	name VARCHAR(64) NOT NULL, 
	start_date DATE NOT NULL, 
	end_date DATE NOT NULL, 
	grade_entry_deadline TIMESTAMP WITH TIME ZONE NOT NULL, 
	is_locked BOOLEAN DEFAULT false NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (academic_year_id, semester_no), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS ai_agent_interaction_logs (
	id BIGSERIAL NOT NULL, 
	session_id UUID NOT NULL, 
	user_id UUID NOT NULL, 
	active_scope VARCHAR(32) NOT NULL, 
	agent_type VARCHAR(32) NOT NULL, 
	local_model_id UUID, 
	prompt_masked TEXT NOT NULL, 
	rag_chunk_ids_json JSONB, 
	response_text TEXT NOT NULL, 
	latency_ms INTEGER NOT NULL, 
	user_feedback_rating INTEGER, 
	teacher_corrected_output TEXT, 
	is_exported_for_training BOOLEAN DEFAULT false NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(local_model_id) REFERENCES ai_local_models (id)
);

CREATE TABLE IF NOT EXISTS ai_knowledge_chunks (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	source_table VARCHAR(64) NOT NULL, 
	source_record_id UUID NOT NULL, 
	class_id UUID, 
	subject_id UUID, 
	visibility_scope VARCHAR(32) DEFAULT 'CLASS_STUDENTS' NOT NULL, 
	chunk_text_anonymized TEXT NOT NULL, 
	embedding_model VARCHAR(64) DEFAULT 'BAAI/bge-m3' NOT NULL, 
	embedding_vector VECTOR(1024), 
	chunk_sha256 VARCHAR(64) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(subject_id) REFERENCES subjects (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id)
);

CREATE TABLE IF NOT EXISTS class_enrollments (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	class_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	academic_year_id UUID NOT NULL, 
	roll_number INTEGER NOT NULL, 
	status VARCHAR(20) DEFAULT 'ACTIVE' NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (class_id, student_id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id)
);

CREATE TABLE IF NOT EXISTS conduct_and_contact_books (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	student_id UUID NOT NULL, 
	class_id UUID NOT NULL, 
	semester_id UUID NOT NULL, 
	conduct_grade VARCHAR(16) NOT NULL, 
	ai_draft_comment TEXT, 
	homeroom_comment TEXT NOT NULL, 
	contact_book_pdf_uri VARCHAR(512), 
	is_sent_to_parent BOOLEAN DEFAULT false NOT NULL, 
	sent_via_channel VARCHAR(32), 
	evaluated_by UUID NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(evaluated_by) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id), 
	FOREIGN KEY(semester_id) REFERENCES semesters (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	UNIQUE (student_id, semester_id)
);

CREATE TABLE IF NOT EXISTS exam_grade_sheets (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	semester_id UUID NOT NULL, 
	class_id UUID NOT NULL, 
	subject_id UUID NOT NULL, 
	assigned_teacher_id UUID NOT NULL, 
	sheet_status VARCHAR(24) DEFAULT 'DRAFT' NOT NULL, 
	sheet_digest_sha256 VARCHAR(64), 
	teacher_s3_sig TEXT, 
	teacher_locked_at TIMESTAMP WITH TIME ZONE, 
	board_approver_id UUID, 
	board_s3_sig TEXT, 
	board_signed_at TIMESTAMP WITH TIME ZONE, 
	unlock_window_expires_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(assigned_teacher_id) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id), 
	UNIQUE (semester_id, class_id, subject_id), 
	FOREIGN KEY(subject_id) REFERENCES subjects (id), 
	FOREIGN KEY(semester_id) REFERENCES semesters (id)
);

CREATE TABLE IF NOT EXISTS learning_materials (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	class_id UUID, 
	subject_id UUID NOT NULL, 
	uploaded_by_teacher_id UUID NOT NULL, 
	title VARCHAR(255) NOT NULL, 
	visibility_scope VARCHAR(32) DEFAULT 'CLASS_STUDENTS' NOT NULL, 
	file_storage_uri VARCHAR(512) NOT NULL, 
	file_sha256 VARCHAR(64) NOT NULL, 
	mime_type VARCHAR(128) NOT NULL, 
	is_vector_indexed BOOLEAN DEFAULT true NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(uploaded_by_teacher_id) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(subject_id) REFERENCES subjects (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id)
);

CREATE TABLE IF NOT EXISTS moet_sync_reports (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	academic_year_id UUID NOT NULL, 
	semester_id UUID, 
	report_type VARCHAR(64) NOT NULL, 
	payload_xml_json_uri VARCHAR(512) NOT NULL, 
	payload_sha256 VARCHAR(64) NOT NULL, 
	approved_by_board_id UUID NOT NULL, 
	moet_response_code VARCHAR(64), 
	sync_status VARCHAR(24) DEFAULT 'SYNCED' NOT NULL, 
	synced_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(semester_id) REFERENCES semesters (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS student_leave_requests (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	student_id UUID NOT NULL, 
	class_id UUID NOT NULL, 
	from_date DATE NOT NULL, 
	to_date DATE NOT NULL, 
	reason TEXT NOT NULL, 
	attachment_uri VARCHAR(512), 
	homeroom_teacher_id UUID NOT NULL, 
	status VARCHAR(20) DEFAULT 'PENDING' NOT NULL, 
	reviewed_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	FOREIGN KEY(homeroom_teacher_id) REFERENCES teacher_profiles (id)
);

CREATE TABLE IF NOT EXISTS teacher_student_qa (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	class_id UUID NOT NULL, 
	subject_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	teacher_id UUID, 
	question_title VARCHAR(255) NOT NULL, 
	question_body TEXT NOT NULL, 
	ai_tutor_draft_answer TEXT, 
	answer_body TEXT, 
	status VARCHAR(20) DEFAULT 'OPEN' NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	answered_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id), 
	FOREIGN KEY(teacher_id) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(subject_id) REFERENCES subjects (id)
);

CREATE TABLE IF NOT EXISTS teaching_assignments (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	academic_year_id UUID NOT NULL, 
	semester_id UUID NOT NULL, 
	class_id UUID NOT NULL, 
	subject_id UUID NOT NULL, 
	teacher_id UUID NOT NULL, 
	day_of_week INTEGER NOT NULL, 
	period_slot INTEGER NOT NULL, 
	approval_status VARCHAR(20) DEFAULT 'APPROVED' NOT NULL, 
	approved_by UUID, 
	approved_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id), 
	FOREIGN KEY(subject_id) REFERENCES subjects (id), 
	UNIQUE (semester_id, class_id, subject_id, teacher_id, day_of_week, period_slot), 
	FOREIGN KEY(semester_id) REFERENCES semesters (id), 
	FOREIGN KEY(teacher_id) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id)
);

CREATE TABLE IF NOT EXISTS tuition_invoices (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	invoice_code VARCHAR(32) NOT NULL, 
	student_id UUID NOT NULL, 
	academic_year_id UUID NOT NULL, 
	semester_id UUID NOT NULL, 
	total_amount NUMERIC(14, 2) NOT NULL, 
	paid_amount NUMERIC(14, 2) DEFAULT 0.0 NOT NULL, 
	remaining_debt NUMERIC(14, 2) NOT NULL, 
	due_date DATE NOT NULL, 
	status VARCHAR(20) DEFAULT 'UNPAID' NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (invoice_code), 
	FOREIGN KEY(semester_id) REFERENCES semesters (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	FOREIGN KEY(academic_year_id) REFERENCES academic_years (id)
);

CREATE TABLE IF NOT EXISTS assignments (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	teaching_assignment_id UUID NOT NULL, 
	class_id UUID NOT NULL, 
	subject_id UUID NOT NULL, 
	teacher_id UUID NOT NULL, 
	title VARCHAR(255) NOT NULL, 
	instructions TEXT NOT NULL, 
	assignment_type VARCHAR(24) DEFAULT 'HOMEWORK_FILE' NOT NULL, 
	deadline TIMESTAMP WITH TIME ZONE NOT NULL, 
	late_close_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	max_attempts INTEGER DEFAULT 3 NOT NULL, 
	penalty_rate NUMERIC(5, 2) DEFAULT 10.0 NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(subject_id) REFERENCES subjects (id), 
	FOREIGN KEY(teaching_assignment_id) REFERENCES teaching_assignments (id), 
	FOREIGN KEY(teacher_id) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id)
);

CREATE TABLE IF NOT EXISTS class_logbooks (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	teaching_assignment_id UUID NOT NULL, 
	class_id UUID NOT NULL, 
	teacher_id UUID NOT NULL, 
	teaching_date DATE NOT NULL, 
	period_slot INTEGER NOT NULL, 
	lesson_topic VARCHAR(255) NOT NULL, 
	teacher_remarks TEXT NOT NULL, 
	period_rating VARCHAR(8) DEFAULT 'A' NOT NULL, 
	signed_by_teacher_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(class_id) REFERENCES classes (id), 
	FOREIGN KEY(teaching_assignment_id) REFERENCES teaching_assignments (id), 
	FOREIGN KEY(teacher_id) REFERENCES teacher_profiles (id)
);

CREATE TABLE IF NOT EXISTS exam_grades (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	grade_sheet_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	oral_scores_json JSONB DEFAULT '[]'::jsonb NOT NULL, 
	quiz_15m_scores_json JSONB DEFAULT '[]'::jsonb NOT NULL, 
	period_45m_scores_json JSONB DEFAULT '[]'::jsonb NOT NULL, 
	final_exam_score NUMERIC(4, 2), 
	semester_average NUMERIC(4, 2), 
	status VARCHAR(24) DEFAULT 'DRAFT' NOT NULL, 
	unlock_expires_at TIMESTAMP WITH TIME ZONE, 
	last_modified_by UUID NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (grade_sheet_id, student_id), 
	FOREIGN KEY(grade_sheet_id) REFERENCES exam_grade_sheets (id), 
	CHECK (final_exam_score IS NULL OR (final_exam_score >= 0 AND final_exam_score <= 10)), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id)
);

CREATE TABLE IF NOT EXISTS tuition_payments (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	invoice_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	payment_gateway VARCHAR(24) NOT NULL, 
	gateway_tx_ref VARCHAR(128) NOT NULL, 
	amount_paid NUMERIC(14, 2) NOT NULL, 
	webhook_hmac_sha256 VARCHAR(64) NOT NULL, 
	e_receipt_number VARCHAR(64), 
	e_receipt_pdf_uri VARCHAR(512), 
	authenticated_session_id UUID NOT NULL, 
	payment_status VARCHAR(20) DEFAULT 'SUCCESS' NOT NULL, 
	paid_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (gateway_tx_ref), 
	UNIQUE (e_receipt_number), 
	FOREIGN KEY(invoice_id) REFERENCES tuition_invoices (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id)
);

CREATE TABLE IF NOT EXISTS assignment_submissions (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	assignment_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	attempt_number INTEGER DEFAULT 1 NOT NULL, 
	file_url VARCHAR(512) NOT NULL, 
	file_hash VARCHAR(64) NOT NULL, 
	submitted_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	is_late BOOLEAN DEFAULT false NOT NULL, 
	late_minutes INTEGER DEFAULT 0 NOT NULL, 
	penalty_percent NUMERIC(5, 2) DEFAULT 0.0 NOT NULL, 
	ai_suggested_score NUMERIC(4, 2), 
	ai_suggested_feedback TEXT, 
	raw_score NUMERIC(4, 2), 
	final_score NUMERIC(4, 2), 
	teacher_feedback TEXT, 
	graded_by UUID, 
	graded_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	FOREIGN KEY(graded_by) REFERENCES teacher_profiles (id), 
	CHECK (penalty_percent >= 0 AND penalty_percent <= 100), 
	FOREIGN KEY(assignment_id) REFERENCES assignments (id), 
	UNIQUE (assignment_id, student_id, attempt_number)
);

CREATE TABLE IF NOT EXISTS grade_appeals (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	appeal_code VARCHAR(32) NOT NULL, 
	exam_grade_id UUID NOT NULL, 
	grade_sheet_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	score_component VARCHAR(32) NOT NULL, 
	old_score NUMERIC(4, 2) NOT NULL, 
	proposed_new_score NUMERIC(4, 2) NOT NULL, 
	reason TEXT NOT NULL, 
	evidence_file_uri VARCHAR(512) NOT NULL, 
	ai_ocr_verification_json JSONB, 
	maker_id UUID NOT NULL, 
	maker_s3_sig TEXT NOT NULL, 
	checker_id UUID, 
	checker_s3_sig TEXT, 
	status VARCHAR(24) DEFAULT 'PENDING_APPROVAL' NOT NULL, 
	approved_at TIMESTAMP WITH TIME ZONE, 
	unlock_window_hours INTEGER DEFAULT 24 NOT NULL, 
	worm_audit_id BIGINT NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (appeal_code), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	CHECK (maker_id <> checker_id), 
	FOREIGN KEY(grade_sheet_id) REFERENCES exam_grade_sheets (id), 
	FOREIGN KEY(exam_grade_id) REFERENCES exam_grades (id)
);

CREATE TABLE IF NOT EXISTS period_attendances (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	logbook_id UUID NOT NULL, 
	student_id UUID NOT NULL, 
	attendance_status VARCHAR(20) DEFAULT 'PRESENT' NOT NULL, 
	note VARCHAR(255), 
	recorded_by UUID NOT NULL, 
	recorded_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(student_id) REFERENCES student_profiles (id), 
	UNIQUE (logbook_id, student_id), 
	FOREIGN KEY(recorded_by) REFERENCES teacher_profiles (id), 
	FOREIGN KEY(logbook_id) REFERENCES class_logbooks (id)
);
