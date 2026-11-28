import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Client } from 'pg';
import { conexionAdmin, crearUsuarioDePrueba, eliminarUsuario } from './helpers/db';
import * as schema from '../../src/modules/identity/infrastructure/persistence/schema';
import { AgendaDrizzleUnitOfWork } from '../../src/modules/appointments/infrastructure/persistence/agenda-unit-of-work';
import type { AgendaTransaction, AgendaUnitOfWork } from '../../src/modules/appointments/application/ports/agenda-unit-of-work.port';
import { BloquearAgendaFuerzaMayorUseCase } from '../../src/modules/appointments/application/use-cases/bloquear-agenda-fuerza-mayor.usecase';
import { extraerHoraHospital } from '../../src/modules/appointments/domain/services/hospital-time';
import { AppException } from '../../src/shared/http/app.exception';

function fechaFuturaHospitalIso(diasAdelante: number): string {
  return extraerHoraHospital(new Date(Date.now() + diasAdelante * 24 * 3600 * 1000)).fechaIso;
}

class FaultInjectingAgendaUnitOfWork implements AgendaUnitOfWork {
  constructor(
    private readonly realUow: AgendaDrizzleUnitOfWork,
    private readonly injectFaultOnAudit: () => boolean,
  ) {}

  execute<T>(doctorId: string, operation: (tx: AgendaTransaction) => Promise<T>): Promise<T> {
    return this.realUow.execute(doctorId, async (tx) => {
      const proxyTx: AgendaTransaction = {
        disponibilidad: tx.disponibilidad,
        citas: tx.citas,
        outbox: tx.outbox,
        auditoria: {
          append: async (evento) => {
            if (this.injectFaultOnAudit()) {
              throw new Error('Fallo simulado en auditoría post-modificación para forzar rollback del caso de uso');
            }
            return tx.auditoria.append(evento);
          },
        },
      };
      return operation(proxyTx);
    });
  }
}

const suite = process.env.INTEGRATION_TESTS === '1' ? describe : describe.skip;

suite('Integración: Transacción Atómica y Rollback de Agenda Médica (Hallazgo 4)', () => {
  let db: Client;
  let uow: AgendaDrizzleUnitOfWork;
  let useCase: BloquearAgendaFuerzaMayorUseCase;

  const usuariosCreados: string[] = [];
  const pacientesCreados: string[] = [];
  const especialidadesCreadas: string[] = [];
  const doctoresCreados: string[] = [];
  const schedulesCreados: string[] = [];
  const citasCreadas: string[] = [];
  const bloqueosCreados: string[] = [];

  beforeAll(async () => {
    db = conexionAdmin();
    await db.connect();
    const drizzleDb = drizzle(db, { schema });
    uow = new AgendaDrizzleUnitOfWork(drizzleDb);
    useCase = new BloquearAgendaFuerzaMayorUseCase(uow);
  });

  afterAll(async () => {
    for (const id of bloqueosCreados) {
      await db.query('DELETE FROM doctor_schedule_blocks WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar schedule block ${id}: ${(e as Error).message}`);
      });
    }
    for (const id of citasCreadas) {
      await db.query('DELETE FROM appointments WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar appointment ${id}: ${(e as Error).message}`);
      });
    }
    for (const id of schedulesCreados) {
      await db.query('DELETE FROM doctor_schedules WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar schedule ${id}: ${(e as Error).message}`);
      });
    }
    for (const id of doctoresCreados) {
      await db.query('DELETE FROM doctors WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar doctor ${id}: ${(e as Error).message}`);
      });
    }
    for (const id of especialidadesCreadas) {
      await db.query('DELETE FROM specialties WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar specialty ${id}: ${(e as Error).message}`);
      });
    }
    for (const id of pacientesCreados) {
      await db.query('DELETE FROM patients WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar patient ${id}: ${(e as Error).message}`);
      });
    }
    for (const id of usuariosCreados) {
      await eliminarUsuario(db, id).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar usuario ${id}: ${(e as Error).message}`);
      });
    }
    await db.end();
  });

  async function crearMedicoCompleto(): Promise<{ doctorId: string; specialtyId: string; docUserId: string }> {
    const specialtyId = randomUUID();
    const specCode = `ESP-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    await db.query(
      `INSERT INTO specialties (id, code, name, description, active, created_at, updated_at)
       VALUES ($1, $2, 'Neurología Agenda', 'Especialidad test rollback', true, now(), now())`,
      [specialtyId, specCode],
    );
    especialidadesCreadas.push(specialtyId);

    const docUser = await crearUsuarioDePrueba(db, { rol: 'MEDICO' });
    usuariosCreados.push(docUser.id);

    const doctorId = randomUUID();
    const cmp = `CMP-${Math.floor(10000 + Math.random() * 90000)}`;
    await db.query(
      `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, true, now(), now())`,
      [doctorId, docUser.id, specialtyId, cmp],
    );
    doctoresCreados.push(doctorId);

    for (let day = 1; day <= 7; day++) {
      const scheduleId = randomUUID();
      await db.query(
        `INSERT INTO doctor_schedules (
           id, doctor_id, day_of_week, start_time, end_time, slot_duration_minutes,
           consultorio, active, created_at, updated_at
         ) VALUES ($1, $2, $3, '08:00', '18:00', 20, 'Consultorio Agenda 301', true, now(), now())`,
        [scheduleId, doctorId, day],
      );
      schedulesCreados.push(scheduleId);
    }

    return { doctorId, specialtyId, docUserId: docUser.id };
  }

  async function crearPaciente(userId?: string): Promise<string> {
    const id = randomUUID();
    const docNumber = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
    await db.query(
      `INSERT INTO patients (
         id, user_id, document_type, document_number, first_name, last_name,
         birth_date, created_at, updated_at
       ) VALUES ($1, $2, 'DNI', $3, 'Paciente', 'Agenda', '1985-04-12', now(), now())`,
      [id, userId ?? null, docNumber],
    );
    pacientesCreados.push(id);
    return id;
  }

  async function crearCita(
    patientId: string,
    doctorId: string,
    specialtyId: string,
    fechaHora: Date,
    bookedByUserId: string,
  ): Promise<string> {
    const id = randomUUID();
    const codigo = `CIT-RBK-${Math.floor(100_000 + Math.random() * 899_999)}`;
    await db.query(
      `INSERT INTO appointments (
         id, code, patient_id, doctor_id, specialty_id, date_time, status,
         consultorio, booking_channel, booked_by_user_id, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', 'Consultorio Agenda 301', 'WEB', $7, now(), now())`,
      [id, codigo, patientId, doctorId, specialtyId, fechaHora, bookedByUserId],
    );
    citasCreadas.push(id);
    return id;
  }

  it('revierte completamente la transacción (bloqueo, citas, outbox y auditoría) ante un fallo provocado', async () => {
    // 1. Preparar médico, paciente y 2 citas activas (RESERVADA)
    const { doctorId, specialtyId, docUserId } = await crearMedicoCompleto();
    const patientId1 = await crearPaciente();
    const patientId2 = await crearPaciente();

    const targetDate = fechaFuturaHospitalIso(15);
    // 09:00 y 09:20 Lima (14:00 y 14:20 UTC)
    const cita1Id = await crearCita(
      patientId1,
      doctorId,
      specialtyId,
      new Date(`${targetDate}T14:00:00.000Z`),
      docUserId,
    );
    const cita2Id = await crearCita(
      patientId2,
      doctorId,
      specialtyId,
      new Date(`${targetDate}T14:20:00.000Z`),
      docUserId,
    );

    const blockId = randomUUID();
    const rollbackMarker = `ROLLBACK-${randomUUID()}`;

    // 2. Ejecutar la unidad de trabajo AgendaDrizzleUnitOfWork provocando un error controlado al final
    await expect(
      uow.execute(doctorId, async (tx) => {
        // A. Insertar bloqueo de agenda
        await tx.disponibilidad.createScheduleBlock({
          id: blockId,
          doctorId,
          date: targetDate,
          reason: `Emergencia institucional ${rollbackMarker}`,
          blockedByUserId: docUserId,
        });

        // B. Cancelar citas masivamente a CANCELADA_HOSPITAL
        await tx.citas.cancelBatch([cita1Id, cita2Id], 'Fuerza mayor', docUserId);

        // C. Encolar eventos en outbox
        await tx.outbox.enqueue('APPOINTMENT_CANCELLED_BY_HOSPITAL', {
          marker: rollbackMarker,
          doctorId,
          citas: [cita1Id, cita2Id],
        });

        // D. Registrar auditoría inmutable
        await tx.auditoria.append({
          tipoEvento: 'SCHEDULE_BLOCKED_BY_HOSPITAL',
          actorUsuarioId: docUserId,
          actorRoles: ['ADMINISTRADOR'],
          accion: 'BLOCK_SCHEDULE',
          recursoTipo: 'APPOINTMENT',
          recursoId: doctorId,
          resultado: 'SUCCESS',
          ipOrigen: '127.0.0.1',
          userAgent: null,
          metadata: { marker: rollbackMarker },
        });

        // E. Provocar fallo antes del commit para forzar rollback de toda la unidad de trabajo
        throw new Error(`Fallo forzado para verificación de rollback: ${rollbackMarker}`);
      }),
    ).rejects.toThrow(`Fallo forzado para verificación de rollback: ${rollbackMarker}`);

    // 3. Verificaciones de consistencia en PostgreSQL:

    // 3.1 El bloqueo de agenda NO debe existir
    const blockCheck = await db.query(
      `SELECT id FROM doctor_schedule_blocks WHERE id = $1`,
      [blockId],
    );
    expect(blockCheck.rowCount).toBe(0);

    // 3.2 Ambas citas deben conservar su estado original 'RESERVADA'
    const citasCheck = await db.query(
      `SELECT id, status FROM appointments WHERE id IN ($1, $2)`,
      [cita1Id, cita2Id],
    );
    expect(citasCheck.rowCount).toBe(2);
    for (const row of citasCheck.rows) {
      expect(row.status).toBe('RESERVADA');
    }

    // 3.3 No deben existir eventos en outbox con ese marcador
    const outboxCheck = await db.query(
      `SELECT id FROM outbox WHERE payload->>'marker' = $1`,
      [rollbackMarker],
    );
    expect(outboxCheck.rowCount).toBe(0);

    // 3.4 No deben existir registros en audit_events con ese marcador
    const auditCheck = await db.query(
      `SELECT id FROM audit_events WHERE metadata->>'marker' = $1`,
      [rollbackMarker],
    );
    expect(auditCheck.rowCount).toBe(0);
  });

  it('ejecuta exitosamente BloquearAgendaFuerzaMayorUseCase persistiendo bloqueo, cancelando citas y emitiendo outbox y auditoría', async () => {
    // 1. Preparar médico, paciente y 2 citas activas
    const { doctorId, specialtyId, docUserId } = await crearMedicoCompleto();
    const patientId1 = await crearPaciente();
    const patientId2 = await crearPaciente();

    const targetDate = fechaFuturaHospitalIso(16);
    const cita1Id = await crearCita(
      patientId1,
      doctorId,
      specialtyId,
      new Date(`${targetDate}T15:00:00.000Z`),
      docUserId,
    );
    const cita2Id = await crearCita(
      patientId2,
      doctorId,
      specialtyId,
      new Date(`${targetDate}T15:20:00.000Z`),
      docUserId,
    );

    const adminUser = await crearUsuarioDePrueba(db, { rol: 'ADMINISTRADOR' });
    usuariosCreados.push(adminUser.id);

    // 2. Ejecutar el caso de uso real
    const respuesta = await useCase.ejecutar(
      {
        doctorId,
        date: targetDate,
        reason: 'Congreso médico internacional obligatorio',
      },
      adminUser.id,
    );

    expect(respuesta.affectedAppointmentsCount).toBe(2);
    expect(respuesta.doctorId).toBe(doctorId);
    expect(respuesta.date).toBe(targetDate);

    // 3. Verificar persistencia del bloqueo
    const blockDb = await db.query(
      `SELECT id, active, reason FROM doctor_schedule_blocks WHERE doctor_id = $1 AND date = $2`,
      [doctorId, targetDate],
    );
    expect(blockDb.rowCount).toBe(1);
    expect(blockDb.rows[0].active).toBe(true);
    bloqueosCreados.push(blockDb.rows[0].id);

    // 4. Verificar cancelación de citas a CANCELADA_HOSPITAL
    const citasDb = await db.query(
      `SELECT id, status FROM appointments WHERE id IN ($1, $2)`,
      [cita1Id, cita2Id],
    );
    expect(citasDb.rowCount).toBe(2);
    expect(citasDb.rows[0].status).toBe('CANCELADA_HOSPITAL');
    expect(citasDb.rows[1].status).toBe('CANCELADA_HOSPITAL');

    // 5. Verificar eventos Outbox para las 2 citas canceladas
    const outboxDb = await db.query(
      `SELECT id, event_type, payload FROM outbox WHERE payload->>'date' = $1 AND payload->>'doctorId' = $2`,
      [targetDate, doctorId],
    );
    expect(outboxDb.rowCount).toBe(2);
    for (const row of outboxDb.rows) {
      expect(row.event_type).toBe('APPOINTMENT_CANCELLED_BY_HOSPITAL');
    }

    // 6. Verificar evento de auditoría SCHEDULE_BLOCKED_BY_HOSPITAL
    const auditDb = await db.query(
      `SELECT id, event_type, actor_user_id, result FROM audit_events WHERE resource_id = $1 AND event_type = 'SCHEDULE_BLOCKED_BY_HOSPITAL'`,
      [doctorId],
    );
    expect(auditDb.rowCount).toBe(1);
    expect(auditDb.rows[0].result).toBe('SUCCESS');
    expect(auditDb.rows[0].actor_user_id).toBe(adminUser.id);

    // 7. Intento subsiguiente de bloqueo en la misma fecha debe arrojar 409 Conflict
    await expect(
      useCase.ejecutar(
        {
          doctorId,
          date: targetDate,
          reason: 'Intento duplicado de bloqueo',
        },
        adminUser.id,
      ),
    ).rejects.toThrow(AppException);
  });

  it('ejecuta BloquearAgendaFuerzaMayorUseCase.ejecutar() revirtiendo completamente el caso de uso si una dependencia falla dentro de la transacción', async () => {
    // 1. Preparar médico, paciente y 2 citas activas (RESERVADA)
    const { doctorId, specialtyId, docUserId } = await crearMedicoCompleto();
    const patientId1 = await crearPaciente();
    const patientId2 = await crearPaciente();

    const targetDate = fechaFuturaHospitalIso(20);
    const cita1Id = await crearCita(
      patientId1,
      doctorId,
      specialtyId,
      new Date(`${targetDate}T14:00:00.000Z`),
      docUserId,
    );
    const cita2Id = await crearCita(
      patientId2,
      doctorId,
      specialtyId,
      new Date(`${targetDate}T14:20:00.000Z`),
      docUserId,
    );

    const adminUser = await crearUsuarioDePrueba(db, { rol: 'ADMINISTRADOR' });
    usuariosCreados.push(adminUser.id);

    // 2. Configurar UoW con inyección de falla en auditoría tras registrar cambios en BD
    const fallar = true;
    const faultyUow = new FaultInjectingAgendaUnitOfWork(uow, () => fallar);
    const faultyUseCase = new BloquearAgendaFuerzaMayorUseCase(faultyUow);

    // 3. Ejecutar BloquearAgendaFuerzaMayorUseCase.ejecutar() esperando que falle
    await expect(
      faultyUseCase.ejecutar(
        {
          doctorId,
          date: targetDate,
          reason: 'Emergencia quirúrgica no programada',
        },
        adminUser.id,
      ),
    ).rejects.toThrow('Fallo simulado en auditoría post-modificación para forzar rollback del caso de uso');

    // 4. Verificaciones de consistencia y rollback atómico en PostgreSQL real:

    // 4.1 El bloqueo de agenda NO debe existir en doctor_schedule_blocks
    const blockCheck = await db.query(
      `SELECT id FROM doctor_schedule_blocks WHERE doctor_id = $1 AND date = $2`,
      [doctorId, targetDate],
    );
    expect(blockCheck.rowCount).toBe(0);

    // 4.2 Las citas deben seguir exactamente en estado 'RESERVADA' (no canceladas)
    const citasCheck = await db.query(
      `SELECT id, status FROM appointments WHERE id IN ($1, $2)`,
      [cita1Id, cita2Id],
    );
    expect(citasCheck.rowCount).toBe(2);
    for (const row of citasCheck.rows) {
      expect(row.status).toBe('RESERVADA');
    }

    // 4.3 No deben existir eventos en outbox para ese médico y fecha
    const outboxCheck = await db.query(
      `SELECT id FROM outbox WHERE payload->>'doctorId' = $1 AND payload->>'date' = $2`,
      [doctorId, targetDate],
    );
    expect(outboxCheck.rowCount).toBe(0);

    // 4.4 No deben existir registros en audit_events para este bloqueo fallido
    const auditCheck = await db.query(
      `SELECT id FROM audit_events WHERE resource_id = $1 AND metadata->>'date' = $2`,
      [doctorId, targetDate],
    );
    expect(auditCheck.rowCount).toBe(0);
  });
});
