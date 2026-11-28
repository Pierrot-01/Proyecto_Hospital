-- Migration 0011: Columnas de embeddings vectoriales pgvector y trazabilidad institucional
-- Hospital Regional Docente de Las Mercedes (Chiclayo)

ALTER TABLE document_embeddings
  ADD COLUMN IF NOT EXISTS embedding vector(1536),
  ADD COLUMN IF NOT EXISTS source_document VARCHAR(255),
  ADD COLUMN IF NOT EXISTS official_reference VARCHAR(255),
  ADD COLUMN IF NOT EXISTS last_reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS ix_document_embeddings_hnsw
  ON document_embeddings USING hnsw (embedding vector_cosine_ops);
