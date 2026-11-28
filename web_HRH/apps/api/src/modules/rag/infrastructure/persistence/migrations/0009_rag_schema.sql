-- Migration 0009: Esquema de Asistente Clínico Inteligente y Búsqueda Semántica
-- Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados
-- Hospital Regional Docente de Las Mercedes (Chiclayo)

CREATE TABLE IF NOT EXISTS document_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  keywords TEXT[] DEFAULT '{}',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_document_embeddings_category ON document_embeddings(category);
