import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { BASE_CONOCIMIENTO, FECHA_REVISION_BASE } from './base-conocimiento';

/**
 * Carga (o actualiza) la base de conocimiento verificada al arrancar. Es idempotente:
 * cada documento tiene un id fijo, así que arrancar varias veces o con varias réplicas
 * no duplica nada. No corre en pruebas.
 */
@Injectable()
export class SembradorBaseConocimiento implements OnApplicationBootstrap {
  private readonly logger = new Logger(SembradorBaseConocimiento.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      await this.sembrar();
    } catch (error) {
      // El asistente responde "sin información" si la base no carga; el resto del sistema sigue.
      this.logger.error(`No se pudo cargar la base de conocimiento: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async sembrar(): Promise<number> {
    for (const d of BASE_CONOCIMIENTO) {
      // Drizzle expande un arreglo JS como lista de parámetros; se envía como literal de arreglo de PostgreSQL.
      const keywords = `{${d.keywords.map((k) => `"${k.replace(/["\\]/g, '')}"`).join(',')}}`;
      await this.db.execute(sql`
        INSERT INTO document_embeddings
          (id, category, title, content, keywords, source_document, official_reference,
           last_reviewed_at, source_url, source_verified_at)
        VALUES (${d.id}::uuid, ${d.category}, ${d.title}, ${d.content}, ${keywords}::text[],
                ${d.sourceDocument}, ${d.sourceUrl}, ${FECHA_REVISION_BASE}::timestamptz,
                ${d.sourceUrl}, ${FECHA_REVISION_BASE}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET
          category = EXCLUDED.category,
          title = EXCLUDED.title,
          content = EXCLUDED.content,
          keywords = EXCLUDED.keywords,
          source_document = EXCLUDED.source_document,
          official_reference = EXCLUDED.official_reference,
          last_reviewed_at = EXCLUDED.last_reviewed_at,
          source_url = EXCLUDED.source_url,
          source_verified_at = EXCLUDED.source_verified_at
      `);
    }
    this.logger.log(`Base de conocimiento verificada: ${BASE_CONOCIMIENTO.length} documentos.`);
    return BASE_CONOCIMIENTO.length;
  }
}
