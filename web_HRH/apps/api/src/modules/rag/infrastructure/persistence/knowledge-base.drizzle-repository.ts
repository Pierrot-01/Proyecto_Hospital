import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type { DocumentoGuia, KnowledgeBaseRepository } from '../../application/ports/knowledge-base.repository';
import type { EmbeddingGatewayPort } from '../../application/ports/embedding-gateway.port';

@Injectable()
export class KnowledgeBaseDrizzleRepository implements KnowledgeBaseRepository {
  private readonly logger = new Logger(KnowledgeBaseDrizzleRepository.name);
  private readonly embeddingGateway: EmbeddingGatewayPort | undefined;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Optional() @Inject('EmbeddingGateway') customEmbeddingGateway?: EmbeddingGatewayPort,
  ) {
    this.embeddingGateway = customEmbeddingGateway;
  }

  async searchVector(
    queryEmbedding: number[],
    threshold = 0.65,
    limit = 3,
  ): Promise<DocumentoGuia[]> {
    if (queryEmbedding.length !== 1536 || queryEmbedding.some((n) => !Number.isFinite(n))) {
      throw new Error('Embedding incompatible: se requieren 1536 valores finitos.');
    }
    try {
      const sqlVector = `[${queryEmbedding.join(',')}]`;
      const result = await this.db.execute<{
        id: string;
        category: string;
        title: string;
        content: string;
        keywords: string[];
        source_document: string;
        official_reference: string;
        last_reviewed_at: string;
        score: number;
      }>(sql`
        SELECT id, category, title, content, keywords, source_document, official_reference, last_reviewed_at,
               (1 - (embedding <=> ${sqlVector}::vector)) AS score
          FROM document_embeddings
         WHERE embedding IS NOT NULL AND source_verified_at IS NOT NULL AND source_url IS NOT NULL
           AND (1 - (embedding <=> ${sqlVector}::vector)) >= ${threshold}
         ORDER BY score DESC
         LIMIT ${limit}
      `);

      if (result.rows && result.rows.length > 0) {
        return result.rows.map((row) => ({
          id: row.id,
          category: row.category,
          title: row.title,
          content: row.content,
          keywords: row.keywords ?? [],
          sourceDocument: row.source_document,
          officialReference: row.official_reference,
          ...(row.last_reviewed_at ? { lastReviewedAt: new Date(row.last_reviewed_at) } : {}),
          score: Number(row.score),
          retrievalMode: 'PGVECTOR_COSINE',
        }));
      }
    } catch (error) {
      this.logger.warn(
        `Recuperación pgvector no disponible en este entorno (${error instanceof Error ? error.message : String(error)}). Activando modo degradado trazable.`,
      );
      throw error;
    }

    return [];
  }

  async searchDegradedKeyword(query: string, limit = 3): Promise<DocumentoGuia[]> {
    const palabrasQuery = query
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[¿?¡!,.]/g, '')
      .split(/\s+/)
      .filter((p) => p.length > 2);

    if (palabrasQuery.length === 0) {
      return Promise.resolve([]);
    }

    // Solo corpus revisado: nunca usar textos sintéticos ni metadatos de aprobación inventados.
    const rows = await this.db.execute<{
      id: string; category: string; title: string; content: string; keywords: string[];
      source_document: string; official_reference: string;
    }>(sql`SELECT id, category, title, content, keywords, source_document, official_reference
      FROM document_embeddings WHERE source_verified_at IS NOT NULL AND source_url IS NOT NULL`);
    const resultadosConScore = rows.rows.map((row) => {
      const doc: DocumentoGuia = { ...row, keywords: row.keywords ?? [],
        sourceDocument: row.source_document, officialReference: row.official_reference };
      let matches = 0;
      const textoCompleto = `${doc.title} ${doc.content} ${doc.keywords.join(' ')}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      for (const palabra of palabrasQuery) {
        if (textoCompleto.includes(palabra)) {
          matches += 1;
        }
      }

      const score = Math.min(1, matches / palabrasQuery.length);
      return {
        ...doc,
        score,
        retrievalMode: 'DEGRADED_KEYWORD' as const,
      };
    });

    // Exigir al menos 0.5 de coincidencia en modo degradado
    const filtrados = resultadosConScore
      .filter((r) => (r.score ?? 0) >= 0.5)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    return Promise.resolve(filtrados.slice(0, limit));
  }

  async search(query: string, limit = 3): Promise<DocumentoGuia[]> {
    try {
      if (this.embeddingGateway) {
        try {
          const embedding = await this.embeddingGateway.generarEmbedding(query);
          // Sin coincidencias no se reduce el umbral ni se simula éxito semántico.
          return await this.searchVector(embedding, 0.65, limit);
        } catch (error) {
          this.logger.warn(`Fallo de recuperación semántica: ${error instanceof Error ? error.message : String(error)}`);
          return await this.searchDegradedKeyword(query, limit);
        }
      }
      this.logger.warn('Embeddings semánticos sin configurar; solo búsqueda léxica de fuentes verificadas.');
      return await this.searchDegradedKeyword(query, limit);
    } catch (error) {
      this.logger.warn(`Corpus no disponible: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  }

  async save(doc: DocumentoGuia, embedding?: number[]): Promise<void> {
    try {
      const sqlVector = embedding ? `[${embedding.join(',')}]` : null;
      await this.db.execute(sql`
        INSERT INTO document_embeddings (id, category, title, content, keywords, source_document, official_reference, last_reviewed_at, embedding)
        VALUES (
          ${doc.id}::uuid,
          ${doc.category},
          ${doc.title},
          ${doc.content},
          ${doc.keywords}::text[],
          ${doc.sourceDocument ?? null},
          ${doc.officialReference ?? null},
          ${doc.lastReviewedAt ? doc.lastReviewedAt.toISOString() : null}::timestamptz,
          ${sqlVector ? sql`${sqlVector}::vector` : null}
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          content = EXCLUDED.content,
          keywords = EXCLUDED.keywords,
          source_document = EXCLUDED.source_document,
          official_reference = EXCLUDED.official_reference,
          last_reviewed_at = EXCLUDED.last_reviewed_at,
          embedding = EXCLUDED.embedding,
          source_verified_at = NULL,
          source_url = NULL
      `);
    } catch (error) {
      this.logger.error(`Fallo al persistir guía en PostgreSQL: ${error instanceof Error ? error.message : String(error)}`);
      throw error; // No silenciar errores de persistencia
    }
  }
}
