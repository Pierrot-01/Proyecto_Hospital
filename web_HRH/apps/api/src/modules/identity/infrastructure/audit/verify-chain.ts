import { Client } from 'pg';
import { cargarEnv } from '../../../../shared/config/load-env';
import { CadenaAuditoria } from '../../domain/services/cadena-auditoria';
import type { EventoAuditoriaProps } from '../../domain/entities/evento-auditoria';

interface FilaAuditoria {
  id: string;
  sequence: string;
  event_type: string;
  actor_user_id: string | null;
  actor_roles: string[];
  action: string;
  resource_type: string;
  resource_id: string | null;
  result: 'SUCCESS' | 'DENIED' | 'ERROR';
  ip_origin: string;
  user_agent: string | null;
  occurred_at: Date;
  metadata: Record<string, unknown>;
  prev_hash: string | null;
  hash: string;
}

async function main(): Promise<void> {
  cargarEnv();
  const connectionString = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Falta DATABASE_URL para verificar la cadena.');

  const client = new Client({ connectionString });
  await client.connect();
  try {
    const resultado = await client.query<FilaAuditoria>(
      'SELECT * FROM audit_events ORDER BY sequence ASC',
    );
    const eventos: EventoAuditoriaProps[] = resultado.rows.map((fila) => ({
      id: fila.id,
      secuencia: Number(fila.sequence),
      tipoEvento: fila.event_type,
      actorUsuarioId: fila.actor_user_id,
      actorRoles: fila.actor_roles,
      accion: fila.action,
      recursoTipo: fila.resource_type as EventoAuditoriaProps['recursoTipo'],
      recursoId: fila.resource_id,
      resultado: fila.result,
      ipOrigen: fila.ip_origin,
      userAgent: fila.user_agent,
      ocurridoEn: fila.occurred_at,
      metadata: fila.metadata,
      prevHash: fila.prev_hash,
      hash: fila.hash,
    }));

    const verificacion = new CadenaAuditoria().verificar(eventos);
    if (!verificacion.valida) {
      process.stderr.write(
        `Cadena de auditoría INVÁLIDA en la secuencia ${verificacion.primerInconsistente}.\n`,
      );
      process.exitCode = 1;
      return;
    }
    process.stdout.write(`Cadena de auditoría válida (${eventos.length} eventos).\n`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
