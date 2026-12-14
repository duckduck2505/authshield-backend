-- AuthShield worm_audit_db PostgreSQL 16 baseline, revision 1.

CREATE TABLE IF NOT EXISTS audit_logs (
	id BIGSERIAL NOT NULL, 
	actor_user_id UUID, 
	actor_role VARCHAR(32) NOT NULL, 
	acr_level VARCHAR(8) NOT NULL, 
	subsystem_code VARCHAR(16) NOT NULL, 
	use_case_code VARCHAR(32) NOT NULL, 
	action_type VARCHAR(64) NOT NULL, 
	target_table VARCHAR(64) NOT NULL, 
	target_record_id VARCHAR(128) NOT NULL, 
	before_state_json JSONB, 
	after_state_json JSONB, 
	digital_signatures_json JSONB, 
	client_ip INET NOT NULL, 
	prev_hmac_hash VARCHAR(64) NOT NULL, 
	entry_hmac_hash VARCHAR(64) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (entry_hmac_hash)
);

CREATE INDEX IF NOT EXISTS idx_worm_audit_actor_uc ON audit_logs (actor_user_id, use_case_code);

CREATE INDEX IF NOT EXISTS idx_worm_audit_time_sub ON audit_logs (created_at, subsystem_code);
