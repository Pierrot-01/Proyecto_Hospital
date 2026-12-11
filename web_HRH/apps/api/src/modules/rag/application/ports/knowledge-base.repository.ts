export interface DocumentoGuia {
  id: string;
  category: string;
  title: string;
  content: string;
  keywords: string[];
  sourceDocument?: string | undefined;
  officialReference?: string | undefined;
  sourceUrl?: string | undefined;
  lastReviewedAt?: Date | undefined;
  score?: number | undefined;
  retrievalMode?: 'PGVECTOR_COSINE' | 'DEGRADED_KEYWORD' | undefined;
}

export interface KnowledgeBaseRepository {
  searchVector(queryEmbedding: number[], threshold?: number, limit?: number): Promise<DocumentoGuia[]>;
  searchDegradedKeyword(query: string, limit?: number): Promise<DocumentoGuia[]>;
  search(query: string, limit?: number): Promise<DocumentoGuia[]>;
  save(doc: DocumentoGuia, embedding?: number[]): Promise<void>;
}
