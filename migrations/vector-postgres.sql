CREATE INDEX IF NOT EXISTS ai_chunks_cosine_idx ON ai_knowledge_chunks
USING hnsw (embedding_vector vector_cosine_ops) WHERE embedding_vector IS NOT NULL;

CREATE INDEX IF NOT EXISTS ai_chunks_scope_idx ON ai_knowledge_chunks (class_id, subject_id, visibility_scope);

ALTER TABLE ai_knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_knowledge_chunks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_chunk_read ON ai_knowledge_chunks;
CREATE POLICY ai_chunk_read ON ai_knowledge_chunks FOR SELECT USING (
    current_setting('authshield.scope', true) = 'BOARD'
    OR (
        current_setting('authshield.scope', true) IN ('TEACHER', 'STUDENT')
        AND visibility_scope = 'PUBLIC_SCHOOL' AND class_id IS NULL
    )
    OR (
        current_setting('authshield.scope', true) = 'STUDENT'
        AND visibility_scope = 'CLASS_STUDENTS'
        AND EXISTS (
            SELECT 1 FROM class_enrollments e
            JOIN student_profiles s ON e.student_id = s.id
            WHERE s.user_id = NULLIF(current_setting('authshield.actor_id', true), '')::uuid
              AND e.class_id = ai_knowledge_chunks.class_id AND e.status = 'ACTIVE'
        )
    )
    OR (
        current_setting('authshield.scope', true) = 'TEACHER'
        AND EXISTS (
            SELECT 1 FROM teaching_assignments a
            JOIN teacher_profiles t ON a.teacher_id = t.id
            WHERE t.user_id = NULLIF(current_setting('authshield.actor_id', true), '')::uuid
              AND a.class_id = ai_knowledge_chunks.class_id
              AND a.subject_id = ai_knowledge_chunks.subject_id
              AND a.approval_status = 'APPROVED'
              AND (ai_knowledge_chunks.visibility_scope = 'CLASS_STUDENTS'
                   OR (ai_knowledge_chunks.visibility_scope = 'INTERNAL_COUNCIL_ONLY'
                       AND t.teacher_type <> 'VISITING' AND t.can_view_internal_council_docs))
        )
    )
);

DROP POLICY IF EXISTS ai_chunk_insert ON ai_knowledge_chunks;
CREATE POLICY ai_chunk_insert ON ai_knowledge_chunks FOR INSERT WITH CHECK (
    current_setting('authshield.scope', true) = 'TEACHER'
    AND source_table = 'learning_materials'
    AND EXISTS (
        SELECT 1 FROM learning_materials l
        JOIN teacher_profiles t ON l.uploaded_by_teacher_id = t.id
        JOIN teaching_assignments a ON a.teacher_id = t.id
          AND a.class_id = l.class_id AND a.subject_id = l.subject_id
        WHERE t.user_id = NULLIF(current_setting('authshield.actor_id', true), '')::uuid
          AND a.approval_status = 'APPROVED' AND l.id = ai_knowledge_chunks.source_record_id
          AND l.class_id = ai_knowledge_chunks.class_id AND l.subject_id = ai_knowledge_chunks.subject_id
          AND l.visibility_scope = ai_knowledge_chunks.visibility_scope
          AND (l.visibility_scope = 'CLASS_STUDENTS'
               OR (l.visibility_scope = 'INTERNAL_COUNCIL_ONLY'
                   AND t.teacher_type <> 'VISITING' AND t.can_view_internal_council_docs))
     )
);

DROP POLICY IF EXISTS ai_chunk_delete ON ai_knowledge_chunks;
CREATE POLICY ai_chunk_delete ON ai_knowledge_chunks FOR DELETE USING (
    current_setting('authshield.scope', true) = 'TEACHER'
    AND source_table = 'learning_materials'
    AND EXISTS (
        SELECT 1 FROM learning_materials l JOIN teacher_profiles t ON l.uploaded_by_teacher_id = t.id
        WHERE t.user_id = NULLIF(current_setting('authshield.actor_id', true), '')::uuid
          AND l.id = ai_knowledge_chunks.source_record_id
    )
);
