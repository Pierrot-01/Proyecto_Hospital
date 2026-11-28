-- Migration 0008: Esquema de Resultados de Laboratorio e Imágenes Diagnósticas
-- Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados
-- Hospital Regional Docente de Las Mercedes (Chiclayo)

DO $$ BEGIN
  CREATE TYPE diagnostic_service_type AS ENUM ('LABORATORIO', 'IMAGENES');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE diagnostic_status AS ENUM ('PENDIENTE_VALIDACION', 'VALIDADO', 'RECHAZADO');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS diagnostic_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  service_type diagnostic_service_type NOT NULL,
  area_or_modality VARCHAR(50) NOT NULL,
  exam_code VARCHAR(50) NOT NULL,
  exam_name VARCHAR(150) NOT NULL,
  status diagnostic_status NOT NULL DEFAULT 'PENDIENTE_VALIDACION',
  uploaded_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  report_file_key VARCHAR(255) NOT NULL,
  report_file_name VARCHAR(255) NOT NULL,
  report_mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
  report_size_bytes INTEGER NOT NULL,
  report_hash_sha256 VARCHAR(64) NOT NULL,
  validated_by_doctor_id UUID REFERENCES doctors(id) ON DELETE RESTRICT,
  validated_at TIMESTAMPTZ,
  hmac_signature VARCHAR(128),
  qr_payload VARCHAR(255),
  rejection_reason VARCHAR(500),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_diagnostic_results_patient ON diagnostic_results(patient_id, status);
CREATE INDEX IF NOT EXISTS ix_diagnostic_results_status ON diagnostic_results(status, service_type);
CREATE INDEX IF NOT EXISTS ix_diagnostic_results_hash ON diagnostic_results(report_hash_sha256);

CREATE TABLE IF NOT EXISTS diagnostic_study_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID NOT NULL REFERENCES diagnostic_results(id) ON DELETE CASCADE,
  file_key VARCHAR(255) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(50) NOT NULL,
  size_bytes INTEGER NOT NULL,
  hash_sha256 VARCHAR(64) NOT NULL,
  asset_order SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_diagnostic_study_assets_result ON diagnostic_study_assets(result_id);
