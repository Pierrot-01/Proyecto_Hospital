import { createHash } from 'node:crypto';
import type { EventoAuditoriaProps } from '../entities/evento-auditoria';

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`).join(',')}}`;
}

export interface EntradaHashAuditoria {
  tipoEvento: string;
  actorUsuarioId: string | null;
  actorRoles: string[];
  accion: string;
  recursoTipo: string;
  recursoId: string | null;
  resultado: string;
  ipOrigen: string;
  ocurridoEn: Date;
  metadata: Record<string, unknown>;
}

export class CadenaAuditoria {
  canonicalizar(entrada: EntradaHashAuditoria): string {
    return canonicalize({
      tipoEvento: entrada.tipoEvento,
      actorUsuarioId: entrada.actorUsuarioId,
      actorRoles: [...entrada.actorRoles].sort(),
      accion: entrada.accion,
      recursoTipo: entrada.recursoTipo,
      recursoId: entrada.recursoId,
      resultado: entrada.resultado,
      ipOrigen: entrada.ipOrigen,
      ocurridoEn: entrada.ocurridoEn.toISOString(),
      metadata: entrada.metadata,
    });
  }

  calcularHash(entrada: EntradaHashAuditoria, prevHash: string | null): string {
    return createHash('sha256')
      .update(`${this.canonicalizar(entrada)}|${prevHash ?? ''}`)
      .digest('hex');
  }

  verificar(eventos: readonly EventoAuditoriaProps[]): { valida: boolean; primerInconsistente: number | null } {
    let prevHash: string | null = null;
    for (const evento of eventos) {
      const esperado = this.calcularHash(evento, prevHash);
      if (esperado !== evento.hash || evento.prevHash !== prevHash) {
        return { valida: false, primerInconsistente: evento.secuencia };
      }
      prevHash = evento.hash;
    }
    return { valida: true, primerInconsistente: null };
  }
}
