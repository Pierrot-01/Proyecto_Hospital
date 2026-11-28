-- No se aprueban fuentes existentes automáticamente. Revisión documental pendiente.
ALTER TABLE document_embeddings
  ADD COLUMN source_url TEXT,
  ADD COLUMN source_verified_at TIMESTAMPTZ;
