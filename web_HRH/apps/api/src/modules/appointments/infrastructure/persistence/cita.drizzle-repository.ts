import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, lte, notInArray, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { Cita, type EstadoCita } from '../../domain/entities/cita';
import type { CitaRepository, FiltroCitasPaciente } from '../../application/ports/cita.repository';
import { appointments, doctorScheduleBlocks } from './schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';

type FilaCita = typeof appointments.$inferSelect;

@Injectable()
export class CitaDrizzleRepository implements CitaRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  private mapearAFila(cita: Cita) {
    return {
      id: cita.id,
      code: cita.codigo,
      patientId: cita.pacienteId,
      doctorId: cita.medicoId,
      specialtyId: cita.especialidadId,
      dateTime: cita.fechaHora,
      status: cita.estado,
      consultorio: cita.consultorio,
      bookingChannel: cita.canalReserva,
      bookedByUserId: cita.reservadoPorUsuarioId,
      cancellationReason: cita.motivoCancelacion ?? null,
      cancelledAt: cita.canceladoEn ?? null,
      cancelledByUserId: cita.canceladoPorUsuarioId ?? null,
      createdAt: cita.creadoEn,
      updatedAt: cita.actualizadoEn,
      version: cita.version,
    };
  }

  private mapearADominio(fila: FilaCita): Cita {
    return new Cita({
      id: fila.id,
      codigo: fila.code,
      pacienteId: fila.patientId,
      medicoId: fila.doctorId,
      especialidadId: fila.specialtyId,
      fechaHora: new Date(fila.dateTime),
      estado: fila.status,
      consultorio: fila.consultorio,
      canalReserva: fila.bookingChannel,
      reservadoPorUsuarioId: fila.bookedByUserId,
      motivoCancelacion: fila.cancellationReason,
      canceladoEn: fila.cancelledAt ? new Date(fila.cancelledAt) : null,
      canceladoPorUsuarioId: fila.cancelledByUserId,
      creadoEn: new Date(fila.createdAt),
      actualizadoEn: new Date(fila.updatedAt),
      version: fila.version,
    });
  }

  async save(cita: Cita): Promise<void> {
    const valores = this.mapearAFila(cita);
    await this.db.transaction(async (tx) => {
      // Mismo candado PostgreSQL que el bloqueo de agenda: evita reservar entre su lectura y commit.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${cita.medicoId}, 0))`);
      if (cita.estado === 'RESERVADA') {
        const fecha = new Date(cita.fechaHora.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const [bloqueo] = await tx.select({ id: doctorScheduleBlocks.id }).from(doctorScheduleBlocks)
          .where(and(eq(doctorScheduleBlocks.doctorId, cita.medicoId),
            eq(doctorScheduleBlocks.date, fecha), eq(doctorScheduleBlocks.active, true))).limit(1);
        if (bloqueo) throw new AppException(ERRORES.CONFLICT, 409, 'La agenda está bloqueada para esa fecha.');
      }
      await tx
      .insert(appointments)
      .values(valores)
      .onConflictDoUpdate({
        target: appointments.id,
        set: {
          status: valores.status,
          cancellationReason: valores.cancellationReason,
          cancelledAt: valores.cancelledAt,
          cancelledByUserId: valores.cancelledByUserId,
          updatedAt: valores.updatedAt,
          version: valores.version,
        },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(appointments).where(eq(appointments.id, id));
  }

  async findById(id: string): Promise<Cita | null> {
    const filas = await this.db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
    if (!filas[0]) return null;
    return this.mapearADominio(filas[0]);
  }

  async findByCode(code: string): Promise<Cita | null> {
    const filas = await this.db.select().from(appointments).where(eq(appointments.code, code)).limit(1);
    if (!filas[0]) return null;
    return this.mapearADominio(filas[0]);
  }

  async findByPatientId(filtro: FiltroCitasPaciente): Promise<{ items: Cita[]; total: number }> {
    const condiciones = [eq(appointments.patientId, filtro.patientId)];

    if (filtro.status) {
      condiciones.push(eq(appointments.status, filtro.status as EstadoCita));
    }

    const whereClause = and(...condiciones);

    const [conteo] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(appointments)
      .where(whereClause);

    const total = conteo?.count ?? 0;
    const offset = (filtro.page - 1) * filtro.pageSize;

    const filas = await this.db
      .select()
      .from(appointments)
      .where(whereClause)
      .orderBy(desc(appointments.dateTime))
      .limit(filtro.pageSize)
      .offset(offset);

    return {
      items: filas.map((f) => this.mapearADominio(f)),
      total,
    };
  }

  async findActiveByPatientId(patientId: string): Promise<Cita[]> {
    const filas = await this.db
      .select()
      .from(appointments)
      .where(and(eq(appointments.patientId, patientId), eq(appointments.status, 'RESERVADA')));

    return filas.map((f) => this.mapearADominio(f));
  }

  async findActiveByDoctorAndSlot(doctorId: string, dateTime: Date): Promise<Cita | null> {
    const filas = await this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, doctorId),
          eq(appointments.dateTime, dateTime),
          notInArray(appointments.status, ['CANCELADA', 'CANCELADA_HOSPITAL']),
        ),
      )
      .limit(1);

    if (!filas[0]) return null;
    return this.mapearADominio(filas[0]);
  }

  async findActiveByDoctorAndDate(doctorId: string, dateFrom: Date, dateTo: Date): Promise<Cita[]> {
    const filas = await this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, doctorId),
          gte(appointments.dateTime, dateFrom),
          lte(appointments.dateTime, dateTo),
          eq(appointments.status, 'RESERVADA'),
        ),
      );

    return filas.map((f) => this.mapearADominio(f));
  }

  async cancelBatch(ids: string[], reason: string, cancelledByUserId: string): Promise<number> {
    if (ids.length === 0) return 0;
    await this.db
      .update(appointments)
      .set({
        status: 'CANCELADA_HOSPITAL',
        cancellationReason: reason,
        cancelledAt: new Date(),
        cancelledByUserId: cancelledByUserId,
        updatedAt: new Date(),
      })
      .where(inArray(appointments.id, ids));

    return ids.length;
  }

  async getNextCodeSequence(): Promise<string> {
    const anio = new Date().getFullYear();
    try {
      const resultado = await this.db.execute<{ next_val: string | number }>(
        sql`SELECT nextval('appointment_code_seq') AS next_val`,
      );
      const filas =
        (resultado as unknown as { rows?: Array<{ next_val: string | number }> })?.rows ??
        (resultado as unknown as Array<{ next_val: string | number }>);
      const val = filas?.[0]?.next_val;
      if (val !== undefined && val !== null) {
        return `CIT-${anio}-${Number(val).toString().padStart(6, '0')}`;
      }
    } catch {
      // Fallback seguro si no existe la secuencia en el contexto de pruebas en memoria
    }

    const [resultado] = await this.db.select({ count: sql<number>`count(*)::int` }).from(appointments);
    const correlativo = (resultado?.count ?? 0) + 1;
    return `CIT-${anio}-${correlativo.toString().padStart(6, '0')}`;
  }
}
