-- Migration 0014: Limpieza diferida segura de borradores huérfanos en MinIO
-- Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados
-- Hospital Regional Docente de Las Mercedes (Chiclayo)

CREATE TABLE IF NOT EXISTS storage_cleanup_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket VARCHAR(100) NOT NULL DEFAULT 'hospital-diagnostics',
  object_key VARCHAR(255) NOT NULL,
  result_id UUID REFERENCES diagnostic_results(id) ON DELETE SET NULL,
  origin VARCHAR(40) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  attempts SMALLINT NOT NULL DEFAULT 0,
  max_attempts SMALLINT NOT NULL DEFAULT 10,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  CONSTRAINT ck_storage_cleanup_status CHECK (
    status IN ('PENDING', 'PROCESSING', 'DELETED', 'ALREADY_ABSENT', 'SKIPPED_REFERENCED', 'FAILED')
  ),
  CONSTRAINT ck_storage_cleanup_origin CHECK (
    origin IN ('RECTIFY_POST_COMMIT', 'UPLOAD_COMPENSATION_FAILED', 'MANUAL_CANDIDATE')
  ),
  CONSTRAINT ck_storage_cleanup_attempts CHECK (attempts >= 0 AND max_attempts >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_storage_cleanup_active_key
  ON storage_cleanup_candidates (bucket, object_key)
  WHERE status IN ('PENDING', 'PROCESSING');

CREATE INDEX IF NOT EXISTS ix_storage_cleanup_due
  ON storage_cleanup_candidates (next_attempt_at)
  WHERE status IN ('PENDING', 'PROCESSING');

CREATE INDEX IF NOT EXISTS ix_storage_cleanup_result
  ON storage_cleanup_candidates (result_id)
  WHERE result_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_diagnostic_results_report_key
  ON diagnostic_results (report_file_key);

CREATE INDEX IF NOT EXISTS ix_diagnostic_study_assets_file_key
  ON diagnostic_study_assets (file_key);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hhrh_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE storage_cleanup_candidates TO hhrh_app;
  END IF;
END
$$;
