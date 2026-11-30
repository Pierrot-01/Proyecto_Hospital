import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type {
  DatosRegistro,
  FichaPaciente,
  NivelAcceso,
  OrigenRegistro,
  RegistroRepository,
  SolicitudPendienteConTitular,
  SolicitudVerificacion,
} from '../../application/ports/registro.repository';

/** Base de datos o transacción: ambas exponen `execute` con SQL parametrizado. */
type EjecutorSql = Pick<Database, 'execute'>;

interface FilaSolicitud {
  id: string;
  user_id: string;
  status: SolicitudVerificacion['estado'];
  document_front_key: string;
  document_back_key: string;
  selfie_key: string;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: Date | string | null;
  created_at: Date | string;
}

const aFecha = (v: Date | string | null): Date | null => (v === null ? null : new Date(v));

function aSolicitud(f: FilaSolicitud): SolicitudVerificacion {
  return {
    id: f.id,
    userId: f.user_id,
    estado: f.status,
    claveAnverso: f.document_front_key,
    claveReverso: f.document_back_key,
    claveSelfie: f.selfie_key,
    motivoRechazo: f.rejection_reason,
    revisadoPor: f.reviewed_by,
    revisadoEn: aFecha(f.reviewed_at),
    creadoEn: new Date(f.created_at),
  };
}

@Injectable()
export class RegistroDrizzleRepository implements RegistroRepository {
  constructor(@Inject(DRIZZLE) private readonly db: EjecutorSql) {}

  private async filas<T>(consulta: ReturnType<typeof sql>): Promise<T[]> {
    const r = await this.db.execute(consulta);
    return r.rows as T[];
  }

  async findRegistro(userId: string): Promise<DatosRegistro | null> {
    const [f] = await this.filas<{
      user_id: string;
      access_level: NivelAcceso;
      origin: OrigenRegistro;
      must_change_password: boolean;
      temp_password_expires_at: Date | string | null;
    }>(sql`SELECT user_id, access_level, origin, must_change_password, temp_password_expires_at
           FROM account_onboarding WHERE user_id = ${userId}`);
    if (!f) return null;
    return {
      userId: f.user_id,
      nivel: f.access_level,
      origen: f.origin,
      debeCambiarPassword: f.must_change_password,
      claveTemporalVenceEn: aFecha(f.temp_password_expires_at),
    };
  }

  async guardarRegistro(d: Parameters<RegistroRepository['guardarRegistro']>[0]): Promise<void> {
    const verificadoEn = d.nivel === 'N2' ? d.ahora : null;
    await this.db.execute(sql`
      INSERT INTO account_onboarding (user_id, access_level, origin, must_change_password,
        temp_password_expires_at, registered_by, verified_by, verified_at, created_at, updated_at)
      VALUES (${d.userId}, ${d.nivel}, ${d.origen}, ${d.debeCambiarPassword},
        ${d.claveTemporalVenceEn}, ${d.registradoPor}, ${d.verificadoPor}, ${verificadoEn},
        ${d.ahora}, ${d.ahora})
      ON CONFLICT (user_id) DO UPDATE SET
        access_level = EXCLUDED.access_level,
        must_change_password = EXCLUDED.must_change_password,
        temp_password_expires_at = EXCLUDED.temp_password_expires_at,
        verified_by = COALESCE(EXCLUDED.verified_by, account_onboarding.verified_by),
        verified_at = COALESCE(EXCLUDED.verified_at, account_onboarding.verified_at),
        updated_at = EXCLUDED.updated_at`);
  }

  async elevarANivel2(userId: string, verificadoPor: string, ahora: Date): Promise<void> {
    await this.db.execute(sql`
      UPDATE account_onboarding
         SET access_level = 'N2', verified_by = ${verificadoPor}, verified_at = ${ahora}, updated_at = ${ahora}
       WHERE user_id = ${userId}`);
  }

  async marcarPasswordCambiada(userId: string, ahora: Date): Promise<void> {
    await this.db.execute(sql`
      UPDATE account_onboarding
         SET must_change_password = false, temp_password_expires_at = NULL, updated_at = ${ahora}
       WHERE user_id = ${userId} AND must_change_password`);
  }

  async findFichaPorDocumento(tipo: string, numero: string): Promise<FichaPaciente | null> {
    const [f] = await this.filas<{ id: string; user_id: string | null }>(
      sql`SELECT id, user_id FROM patients WHERE document_type = ${tipo} AND document_number = ${numero} LIMIT 1`,
    );
    return f ? { id: f.id, userId: f.user_id } : null;
  }

  async crearFicha(d: Parameters<RegistroRepository['crearFicha']>[0]): Promise<void> {
    await this.db.execute(sql`
      INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date)
      VALUES (${d.id}, ${d.userId}, ${d.tipo}, ${d.numero}, ${d.nombres}, ${d.apellidos}, ${d.fechaNacimiento})`);
  }

  async vincularFicha(patientId: string, userId: string): Promise<void> {
    await this.db.execute(
      sql`UPDATE patients SET user_id = ${userId}, updated_at = now() WHERE id = ${patientId} AND user_id IS NULL`,
    );
  }

  async crearSolicitud(d: Parameters<RegistroRepository['crearSolicitud']>[0]): Promise<void> {
    await this.db.execute(sql`
      INSERT INTO identity_verification_requests
        (id, user_id, status, document_front_key, document_back_key, selfie_key, created_at)
      VALUES (${d.id}, ${d.userId}, 'PENDIENTE', ${d.claveAnverso}, ${d.claveReverso}, ${d.claveSelfie}, ${d.ahora})`);
  }

  async findSolicitudPendiente(userId: string): Promise<SolicitudVerificacion | null> {
    const [f] = await this.filas<FilaSolicitud>(
      sql`SELECT * FROM identity_verification_requests WHERE user_id = ${userId} AND status = 'PENDIENTE' LIMIT 1`,
    );
    return f ? aSolicitud(f) : null;
  }

  async findUltimaSolicitud(userId: string): Promise<SolicitudVerificacion | null> {
    const [f] = await this.filas<FilaSolicitud>(
      sql`SELECT * FROM identity_verification_requests WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 1`,
    );
    return f ? aSolicitud(f) : null;
  }

  async findSolicitudParaActualizar(id: string): Promise<SolicitudVerificacion | null> {
    const [f] = await this.filas<FilaSolicitud>(
      sql`SELECT * FROM identity_verification_requests WHERE id = ${id} FOR UPDATE`,
    );
    return f ? aSolicitud(f) : null;
  }

  async findSolicitud(id: string): Promise<SolicitudVerificacion | null> {
    const [f] = await this.filas<FilaSolicitud>(
      sql`SELECT * FROM identity_verification_requests WHERE id = ${id}`,
    );
    return f ? aSolicitud(f) : null;
  }

  async listarPendientes(): Promise<SolicitudPendienteConTitular[]> {
    const filas = await this.filas<
      FilaSolicitud & { document_type: string; document_number: string; first_name: string; last_name: string }
    >(sql`
      SELECT r.*, u.document_type, u.document_number, u.first_name, u.last_name
        FROM identity_verification_requests r
        JOIN users u ON u.id = r.user_id
       WHERE r.status = 'PENDIENTE'
       ORDER BY r.created_at ASC`);
    return filas.map((f) => ({
      ...aSolicitud(f),
      documentType: f.document_type,
      documentNumber: f.document_number,
      nombreCompleto: `${f.first_name} ${f.last_name}`.trim(),
    }));
  }

  async resolverSolicitud(d: Parameters<RegistroRepository['resolverSolicitud']>[0]): Promise<void> {
    await this.db.execute(sql`
      UPDATE identity_verification_requests
         SET status = ${d.estado}, reviewed_by = ${d.revisadoPor}, reviewed_at = ${d.ahora},
             rejection_reason = ${d.motivo}
       WHERE id = ${d.id} AND status = 'PENDIENTE'`);
  }
}
