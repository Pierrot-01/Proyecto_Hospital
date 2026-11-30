import { describe, expect, it, vi } from 'vitest';
import {
  aplicarMigraciones,
  obtenerMigracionesOrdenadas,
  type ClienteSqlMinimo,
} from '../../../src/shared/database/migrate';

describe('Database Migration Runner (A06 & Idempotencia)', () => {
  it('descubre y ordena todas las 15 migraciones de módulos en secuencia numérica', () => {
    const migraciones = obtenerMigracionesOrdenadas();
    const nombres = migraciones.map((m) => m.nombre);

    expect(nombres.length).toBe(17);
    expect(nombres).toEqual([
      '0001_extensions.sql',
      '0002_identity_schema.sql',
      '0003_audit_schema.sql',
      '0004_outbox.sql',
      '0005_audit_append_only.sql',
      '0006_seed_roles_permissions.sql',
      '0007_appointments_schema.sql',
      '0008_diagnostics_schema.sql',
      '0009_rag_schema.sql',
      '0010_schedule_blocks.sql',
      '0011_rag_vector_schema.sql',
      '0012_verified_rag_sources.sql',
      '0013_representation_verification_traceability.sql',
      '0014_storage_cleanup_candidates.sql',
      '0015_storage_cleanup_lease_token.sql',
      '0016_specialties_apoyo_diagnostico.sql',
      '0017_registro_y_verificacion_identidad.sql',
    ]);
  });

  it('aplica todas las migraciones en orden sobre una base vacía registrando cada una en _migrations', async () => {
    const queriesEjecutadas: string[] = [];
    const migrationsTable = new Set<string>();

    const mockClient: ClienteSqlMinimo = {
      async query<T = unknown>(sql: string, params?: unknown[]) {
        queriesEjecutadas.push(sql);

        // Simulación de current_database
        if (sql.includes('current_database()')) {
          return { rows: [{ current_database: 'hhrh_test' }] as unknown as T[] };
        }

        // Simulación de consulta a _migrations
        if (sql.includes('SELECT name FROM _migrations')) {
          return {
            rows: Array.from(migrationsTable).map((name) => ({ name })) as unknown as T[],
          };
        }

        // Simulación de inserción en _migrations
        if (sql.includes('INSERT INTO _migrations')) {
          const nombreMigracion = params?.[0] as string;
          if (nombreMigracion) {
            migrationsTable.add(nombreMigracion);
          }
          return { rows: [] as unknown as T[] };
        }

        return { rows: [] as unknown as T[] };
      },
    };

    const logs: string[] = [];
    const resultado = await aplicarMigraciones(mockClient, {
      logger: (msg) => logs.push(msg),
    });

    expect(resultado.aplicadas.length).toBe(17);
    expect(resultado.omitidas.length).toBe(0);
    expect(resultado.aplicadas).toContain('0012_verified_rag_sources.sql');
    expect(resultado.aplicadas).toContain('0013_representation_verification_traceability.sql');
    expect(resultado.aplicadas).toContain('0014_storage_cleanup_candidates.sql');
    expect(resultado.aplicadas).toContain('0015_storage_cleanup_lease_token.sql');
    expect(migrationsTable.size).toBe(17);

    // Verificar que se aplicó el candado consultivo global de migraciones
    expect(queriesEjecutadas).toContain('SELECT pg_advisory_lock(748291);');
    expect(queriesEjecutadas).toContain('SELECT pg_advisory_unlock(748291);');
  });

  it('es 100% idempotente: una segunda ejecución detecta todas las migraciones y no re-aplica ninguna', async () => {
    const migraciones = obtenerMigracionesOrdenadas();
    // Simular que todas las 12 migraciones ya existen en la base de datos
    const yaRegistradas = new Set(migraciones.map((m) => m.nombre));
    const ddlEjecutados: string[] = [];

    const mockClient: ClienteSqlMinimo = {
      async query<T = unknown>(sql: string) {
        if (sql.includes('CREATE TABLE') && !sql.includes('_migrations')) {
          ddlEjecutados.push(sql);
        }
        if (sql.includes('ALTER TABLE')) {
          ddlEjecutados.push(sql);
        }
        if (sql.includes('current_database()')) {
          return { rows: [{ current_database: 'hhrh_test' }] as unknown as T[] };
        }
        if (sql.includes('SELECT name FROM _migrations')) {
          return {
            rows: Array.from(yaRegistradas).map((name) => ({ name })) as unknown as T[],
          };
        }
        return { rows: [] as unknown as T[] };
      },
    };

    const logs: string[] = [];
    const resultado = await aplicarMigraciones(mockClient, {
      logger: (msg) => logs.push(msg),
    });

    expect(resultado.aplicadas.length).toBe(0);
    expect(resultado.omitidas.length).toBe(17);
    expect(resultado.omitidas).toContain('0012_verified_rag_sources.sql');
    expect(resultado.omitidas).toContain('0013_representation_verification_traceability.sql');
    expect(resultado.omitidas).toContain('0014_storage_cleanup_candidates.sql');
    expect(resultado.omitidas).toContain('0015_storage_cleanup_lease_token.sql');
    // Cero DDL de módulos ejecutados
    expect(ddlEjecutados.length).toBe(0);
    // Verificado que se emitió aviso de "(ya aplicada)" para cada una
    const logsCompletos = logs.join('');
    expect(logsCompletos).toContain('0001_extensions.sql (ya aplicada)');
    expect(logsCompletos).toContain('0012_verified_rag_sources.sql (ya aplicada)');
  });

  it('ejecuta ROLLBACK y propaga error si falla una sentencia SQL dentro de una migración', async () => {
    let transaccionIniciada = false;
    let transaccionRevertida = false;

    const mockClient: ClienteSqlMinimo = {
      async query<T = unknown>(sql: string) {
        if (sql === 'BEGIN') {
          transaccionIniciada = true;
          return { rows: [] as unknown as T[] };
        }
        if (sql === 'ROLLBACK') {
          transaccionRevertida = true;
          return { rows: [] as unknown as T[] };
        }
        if (sql.includes('current_database()')) {
          return { rows: [{ current_database: 'hhrh_test' }] as unknown as T[] };
        }
        if (sql.includes('SELECT name FROM _migrations')) {
          return { rows: [] as unknown as T[] };
        }
        if (sql.includes('CREATE EXTENSION')) {
          throw new Error('Error simulado de sintaxis o permisos en PostgreSQL');
        }
        return { rows: [] as unknown as T[] };
      },
    };

    await expect(
      aplicarMigraciones(mockClient, { logger: vi.fn() }),
    ).rejects.toThrow('Falló la migración 0001_extensions.sql: Error simulado de sintaxis o permisos en PostgreSQL');

    expect(transaccionIniciada).toBe(true);
    expect(transaccionRevertida).toBe(true);
  });
});
