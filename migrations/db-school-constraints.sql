-- Source: Database Design DOCX, explicit DDL checks and Maker–Checker workflow.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.ai_training_datasets'::regclass
          AND conname = 'chk_ai_dataset_pii_scrubbed'
    ) THEN
        ALTER TABLE public.ai_training_datasets ADD CONSTRAINT chk_ai_dataset_pii_scrubbed
            CHECK (pii_scrubbed_verified IS TRUE);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.ai_local_models'::regclass
          AND conname = 'chk_sod04_ai_model_maker_checker'
    ) THEN
        ALTER TABLE public.ai_local_models ADD CONSTRAINT chk_sod04_ai_model_maker_checker
            CHECK (
                (approved_by_checker_id IS NULL OR trained_by_maker_id <> approved_by_checker_id)
                AND (
                    model_status <> 'ACTIVE_PRODUCTION'
                    OR (approved_by_checker_id IS NOT NULL AND checker_s3_sig IS NOT NULL
                        AND char_length(btrim(checker_s3_sig)) > 0)
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.grade_appeals'::regclass
          AND conname = 'chk_grade_appeal_unlock_hours'
    ) THEN
        ALTER TABLE public.grade_appeals ADD CONSTRAINT chk_grade_appeal_unlock_hours
            CHECK (unlock_window_hours = 24);
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.authshield_guard_grade_admin() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('authshield.scope', true) = 'ADMIN' THEN
        RAISE EXCEPTION 'ADMIN workspace cannot change academic grades' USING ERRCODE = '42501';
    END IF;
    RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS chk_sod01_admin_no_grade_mutation ON public.exam_grades;
CREATE TRIGGER chk_sod01_admin_no_grade_mutation
BEFORE INSERT OR UPDATE OR DELETE ON public.exam_grades
FOR EACH STATEMENT EXECUTE FUNCTION public.authshield_guard_grade_admin();

DROP TRIGGER IF EXISTS chk_sod01_admin_no_sheet_mutation ON public.exam_grade_sheets;
CREATE TRIGGER chk_sod01_admin_no_sheet_mutation
BEFORE INSERT OR UPDATE OR DELETE ON public.exam_grade_sheets
FOR EACH STATEMENT EXECUTE FUNCTION public.authshield_guard_grade_admin();
