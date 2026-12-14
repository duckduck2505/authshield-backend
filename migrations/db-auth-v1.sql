-- AuthShield auth_db PostgreSQL 16 baseline, revision 1.

CREATE TABLE IF NOT EXISTS roles (
	code VARCHAR(32) NOT NULL, 
	name VARCHAR(128) NOT NULL, 
	default_workspace VARCHAR(32) NOT NULL, 
	min_acr_level VARCHAR(8) DEFAULT 'S1' NOT NULL, 
	description TEXT NOT NULL, 
	PRIMARY KEY (code)
);

CREATE TABLE IF NOT EXISTS users (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	username VARCHAR(64) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	phone_number VARCHAR(32), 
	vneid_identifier VARCHAR(64), 
	password_hash VARCHAR(512) NOT NULL, 
	must_change_password BOOLEAN DEFAULT false NOT NULL, 
	totp_secret_enc BYTEA, 
	fido2_public_key TEXT, 
	hsm_key_alias VARCHAR(128), 
	account_status VARCHAR(24) DEFAULT 'ACTIVE' NOT NULL, 
	failed_login_count INTEGER DEFAULT 0 NOT NULL, 
	locked_until TIMESTAMP WITH TIME ZONE, 
	last_login_at TIMESTAMP WITH TIME ZONE, 
	created_by UUID, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (username), 
	UNIQUE (email), 
	UNIQUE (vneid_identifier)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	user_id UUID NOT NULL, 
	access_token_jti VARCHAR(64) NOT NULL, 
	refresh_token_hash VARCHAR(128) NOT NULL, 
	granted_roles_json JSONB NOT NULL, 
	active_scope VARCHAR(32) NOT NULL, 
	current_acr VARCHAR(8) DEFAULT 'S1' NOT NULL, 
	step_up_s3_expires_at TIMESTAMP WITH TIME ZONE, 
	channel_type VARCHAR(24) DEFAULT 'WEB_PORTAL' NOT NULL, 
	client_ip INET NOT NULL, 
	user_agent VARCHAR(512), 
	is_revoked BOOLEAN DEFAULT false NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (access_token_jti), 
	UNIQUE (refresh_token_hash), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS external_integrations (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	provider_type VARCHAR(32) NOT NULL, 
	provider_name VARCHAR(128) NOT NULL, 
	endpoint_url VARCHAR(512) NOT NULL, 
	client_id VARCHAR(128) NOT NULL, 
	secret_key_enc BYTEA NOT NULL, 
	is_enabled BOOLEAN DEFAULT true NOT NULL, 
	updated_by UUID NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(updated_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS security_state (
	user_id UUID NOT NULL, 
	last_totp_counter BIGINT DEFAULT -1 NOT NULL, 
	pending_totp_enc BYTEA, 
	totp_failures INTEGER DEFAULT 0 NOT NULL, 
	totp_locked_until TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS user_roles (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	user_id UUID NOT NULL, 
	role_code VARCHAR(32) NOT NULL, 
	is_primary_role BOOLEAN DEFAULT false NOT NULL, 
	assigned_by UUID NOT NULL, 
	assigned_s3_sig TEXT NOT NULL, 
	valid_from TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	valid_until TIMESTAMP WITH TIME ZONE, 
	is_active BOOLEAN DEFAULT true NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(assigned_by) REFERENCES users (id), 
	UNIQUE (user_id, role_code), 
	FOREIGN KEY(role_code) REFERENCES roles (code)
);

CREATE TABLE IF NOT EXISTS step_up_challenges (
	id UUID DEFAULT gen_random_uuid() NOT NULL, 
	session_id UUID NOT NULL, 
	user_id UUID NOT NULL, 
	target_acr VARCHAR(8) NOT NULL, 
	method VARCHAR(32) NOT NULL, 
	action_context VARCHAR(64) NOT NULL, 
	payload_digest_sha256 VARCHAR(64), 
	otp_or_challenge_hash VARCHAR(128) NOT NULL, 
	digital_signature_s3 TEXT, 
	status VARCHAR(20) DEFAULT 'PENDING' NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	verified_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(session_id) REFERENCES auth_sessions (id), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS workspace_switch_logs (
	id BIGSERIAL NOT NULL, 
	session_id UUID NOT NULL, 
	user_id UUID NOT NULL, 
	from_workspace VARCHAR(32) NOT NULL, 
	to_workspace VARCHAR(32) NOT NULL, 
	issued_context_token_jti VARCHAR(64) NOT NULL, 
	switched_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(session_id) REFERENCES auth_sessions (id)
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_active ON auth_sessions (user_id, is_revoked);
