CREATE OR REPLACE FUNCTION authshield_audit_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only';
END;
$$;

DROP TRIGGER IF EXISTS authshield_audit_no_mutation ON audit_logs;
CREATE TRIGGER authshield_audit_no_mutation
BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs
FOR EACH STATEMENT EXECUTE FUNCTION authshield_audit_append_only();

REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM PUBLIC;
