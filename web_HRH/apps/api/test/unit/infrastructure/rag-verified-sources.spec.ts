import { describe, it, expect, vi } from 'vitest';
import type { Database } from '../../../src/shared/database/database.module';
import { KnowledgeBaseDrizzleRepository } from '../../../src/modules/rag/infrastructure/persistence/knowledge-base.drizzle-repository';

describe('RAG sin evidencia o modelo aprobado', () => {
  it('no devuelve guías sintéticas cuando falla la base de datos', async () => {
    const execute = vi.fn().mockRejectedValue(new Error('offline'));
    const repo = new KnowledgeBaseDrizzleRepository({ execute } as unknown as Database);
    expect(await repo.search('ayuno glucosa')).toEqual([]);
  });
  it('no sustituye una búsqueda semántica sin coincidencias por resultados léxicos', async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [] });
    const repo = new KnowledgeBaseDrizzleRepository({ execute } as unknown as Database,
      { generarEmbedding: async () => Array.from({ length: 1536 }, () => 0.1) });
    expect(await repo.search('ayuno glucosa')).toEqual([]);
    expect(execute).toHaveBeenCalledTimes(1);
  });
  it('no consulta pgvector con vectores inválidos', async () => {
    const execute = vi.fn();
    const repo = new KnowledgeBaseDrizzleRepository({ execute } as unknown as Database);
    await expect(repo.searchVector([NaN])).rejects.toThrow('Embedding incompatible');
    expect(execute).not.toHaveBeenCalled();
  });
});
