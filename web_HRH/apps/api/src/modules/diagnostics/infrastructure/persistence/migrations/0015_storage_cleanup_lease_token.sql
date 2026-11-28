-- Migration 0015: Token de propiedad de lease (claim_token) en storage_cleanup_candidates
-- Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados
-- Hospital Regional Docente de Las Mercedes (Chiclayo)

ALTER TABLE storage_cleanup_candidates
  ADD COLUMN IF NOT EXISTS claim_token UUID;

CREATE INDEX IF NOT EXISTS ix_storage_cleanup_claim_token
  ON storage_cleanup_candidates (id, claim_token)
  WHERE status = 'PROCESSING' AND claim_token IS NOT NULL;
