import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, lte, notInArray } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { users } from '../../../identity/infrastructure/persistence/schema';
import type {
  DisponibilidadRepository,
  DoctorData,
  DoctorScheduleData,
  ScheduleBlockData,
  SpecialtyData,
} from '../../application/ports/disponibilidad.repository';
import { appointments, doctorScheduleBlocks, doctorSchedules, doctors, specialties } from './schema';
import { nombreVisibleMedico } from '../../domain/services/nombre-medico';

@Injectable()
export class HorarioDrizzleRepository implements DisponibilidadRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findSpecialtyById(id: string): Promise<SpecialtyData | null> {
    const filas = await this.db
      .select({
        id: specialties.id,
        code: specialties.code,
        name: specialties.name,
        description: specialties.description,
        active: specialties.active,
        createdAt: specialties.createdAt,
        updatedAt: specialties.updatedAt,
      })
      .from(specialties)
      .where(and(eq(specialties.id, id), eq(specialties.active, true)))
      .limit(1);

    return filas[0] ?? null;
  }

  async findSpecialtyByCode(code: string): Promise<SpecialtyData | null> {
    const filas = await this.db
      .select({
        id: specialties.id,
        code: specialties.code,
        name: specialties.name,
        description: specialties.description,
        active: specialties.active,
        createdAt: specialties.createdAt,
        updatedAt: specialties.updatedAt,
      })
      .from(specialties)
      .where(eq(specialties.code, code.toUpperCase()))
      .limit(1);

    return filas[0] ?? null;
  }

  async listSpecialties(onlyActive = true): Promise<SpecialtyData[]> {
    const query = this.db
      .select({
        id: specialties.id,
        code: specialties.code,
        name: specialties.name,
        description: specialties.description,
        active: specialties.active,
        createdAt: specialties.createdAt,
        updatedAt: specialties.updatedAt,
      })
      .from(specialties);

    if (onlyActive) {
      return await query.where(eq(specialties.active, true)).orderBy(specialties.name);
    }
    return await query.orderBy(specialties.name);
  }

  async createSpecialty(specialty: {
    id: string;
    code: string;
    name: string;
    description: string;
    active: boolean;
  }): Promise<void> {
    await this.db.insert(specialties).values({
      id: specialty.id,
      code: specialty.code.toUpperCase(),
      name: specialty.name,
      description: specialty.description,
      active: specialty.active,
    });
  }

  async updateSpecialty(
    id: string,
    datos: { name?: string | undefined; description?: string | undefined; active?: boolean | undefined },
  ): Promise<void> {
    const updatePayload: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (datos.name !== undefined) updatePayload.name = datos.name;
    if (datos.description !== undefined) updatePayload.description = datos.description;
    if (datos.active !== undefined) updatePayload.active = datos.active;

    await this.db.update(specialties).set(updatePayload).where(eq(specialties.id, id));
  }

  async findDoctorById(id: string): Promise<DoctorData | null> {
    const filas = await this.db
      .select({
        id: doctors.id,
        userId: doctors.userId,
        firstName: users.firstName,
        lastName: users.lastName,
        cmpNumber: doctors.cmpNumber,
        rneNumber: doctors.rneNumber,
        specialtyId: specialties.id,
        specialtyName: specialties.name,
        active: doctors.active,
      })
      .from(doctors)
      .innerJoin(users, eq(doctors.userId, users.id))
      .innerJoin(specialties, eq(doctors.specialtyId, specialties.id))
      .where(and(eq(doctors.id, id), eq(doctors.active, true)))
      .limit(1);

    if (!filas[0]) return null;

    return {
      id: filas[0].id,
      userId: filas[0].userId,
      fullName: nombreVisibleMedico(filas[0].firstName, filas[0].lastName),
      cmpNumber: filas[0].cmpNumber,
      rneNumber: filas[0].rneNumber,
      specialtyId: filas[0].specialtyId,
      specialtyName: filas[0].specialtyName,
      active: filas[0].active,
    };
  }

  async findDoctorByUserId(userId: string): Promise<DoctorData | null> {
    const filas = await this.db
      .select({
        id: doctors.id,
        userId: doctors.userId,
        firstName: users.firstName,
        lastName: users.lastName,
        cmpNumber: doctors.cmpNumber,
        rneNumber: doctors.rneNumber,
        specialtyId: specialties.id,
        specialtyName: specialties.name,
        specialtyCode: specialties.code,
        active: doctors.active,
      })
      .from(doctors)
      .innerJoin(users, eq(doctors.userId, users.id))
      .innerJoin(specialties, eq(doctors.specialtyId, specialties.id))
      .where(eq(doctors.userId, userId))
      .limit(1);

    if (!filas[0]) return null;

    return {
      id: filas[0].id,
      userId: filas[0].userId,
      fullName: nombreVisibleMedico(filas[0].firstName, filas[0].lastName),
      cmpNumber: filas[0].cmpNumber,
      rneNumber: filas[0].rneNumber,
      specialtyId: filas[0].specialtyId,
      specialtyName: filas[0].specialtyName,
      specialtyCode: filas[0].specialtyCode,
      active: filas[0].active,
    };
  }

  async findDoctorByCmp(cmp: string): Promise<DoctorData | null> {
    const filas = await this.db
      .select({
        id: doctors.id,
        userId: doctors.userId,
        firstName: users.firstName,
        lastName: users.lastName,
        cmpNumber: doctors.cmpNumber,
        rneNumber: doctors.rneNumber,
        specialtyId: specialties.id,
        specialtyName: specialties.name,
        active: doctors.active,
      })
      .from(doctors)
      .innerJoin(users, eq(doctors.userId, users.id))
      .innerJoin(specialties, eq(doctors.specialtyId, specialties.id))
      .where(eq(doctors.cmpNumber, cmp.toUpperCase()))
      .limit(1);

    if (!filas[0]) return null;

    return {
      id: filas[0].id,
      userId: filas[0].userId,
      fullName: nombreVisibleMedico(filas[0].firstName, filas[0].lastName),
      cmpNumber: filas[0].cmpNumber,
      rneNumber: filas[0].rneNumber,
      specialtyId: filas[0].specialtyId,
      specialtyName: filas[0].specialtyName,
      active: filas[0].active,
    };
  }

  async listDoctors(filter?: { specialtyId?: string | undefined; onlyActive?: boolean | undefined }): Promise<DoctorData[]> {
    const condiciones = [];
    if (filter?.onlyActive ?? true) {
      condiciones.push(eq(doctors.active, true));
    }
    if (filter?.specialtyId) {
      condiciones.push(eq(doctors.specialtyId, filter.specialtyId));
    }

    const filas = await this.db
      .select({
        id: doctors.id,
        userId: doctors.userId,
        firstName: users.firstName,
        lastName: users.lastName,
        cmpNumber: doctors.cmpNumber,
        rneNumber: doctors.rneNumber,
        specialtyId: specialties.id,
        specialtyName: specialties.name,
        active: doctors.active,
      })
      .from(doctors)
      .innerJoin(users, eq(doctors.userId, users.id))
      .innerJoin(specialties, eq(doctors.specialtyId, specialties.id))
      .where(condiciones.length > 0 ? and(...condiciones) : undefined)
      .orderBy(users.lastName, users.firstName);

    return filas.map((f) => ({
      id: f.id,
      userId: f.userId,
      fullName: nombreVisibleMedico(f.firstName, f.lastName),
      cmpNumber: f.cmpNumber,
      rneNumber: f.rneNumber,
      specialtyId: f.specialtyId,
      specialtyName: f.specialtyName,
      active: f.active,
    }));
  }

  async createDoctor(doctor: {
    id: string;
    userId: string;
    specialtyId: string;
    cmpNumber: string;
    rneNumber?: string | null | undefined;
    active: boolean;
  }): Promise<void> {
    await this.db.insert(doctors).values({
      id: doctor.id,
      userId: doctor.userId,
      specialtyId: doctor.specialtyId,
      cmpNumber: doctor.cmpNumber.toUpperCase(),
      rneNumber: doctor.rneNumber ?? null,
      active: doctor.active,
    });
  }

  async findSchedules(filter: {
    specialtyId?: string | undefined;
    doctorId?: string | undefined;
    dayOfWeek?: number | undefined;
  }): Promise<DoctorScheduleData[]> {
    const condiciones = [eq(doctorSchedules.active, true), eq(doctors.active, true)];

    if (filter.specialtyId) {
      condiciones.push(eq(doctors.specialtyId, filter.specialtyId));
    }
    if (filter.doctorId) {
      condiciones.push(eq(doctors.id, filter.doctorId));
    }
    if (filter.dayOfWeek) {
      condiciones.push(eq(doctorSchedules.dayOfWeek, filter.dayOfWeek));
    }

    const filas = await this.db
      .select({
        scheduleId: doctorSchedules.id,
        doctorId: doctors.id,
        firstName: users.firstName,
        lastName: users.lastName,
        cmpNumber: doctors.cmpNumber,
        specialtyId: specialties.id,
        specialtyName: specialties.name,
        dayOfWeek: doctorSchedules.dayOfWeek,
        startTime: doctorSchedules.startTime,
        endTime: doctorSchedules.endTime,
        slotDurationMinutes: doctorSchedules.slotDurationMinutes,
        consultorio: doctorSchedules.consultorio,
      })
      .from(doctorSchedules)
      .innerJoin(doctors, eq(doctorSchedules.doctorId, doctors.id))
      .innerJoin(users, eq(doctors.userId, users.id))
      .innerJoin(specialties, eq(doctors.specialtyId, specialties.id))
      .where(and(...condiciones));

    return filas.map((f) => ({
      scheduleId: f.scheduleId,
      doctorId: f.doctorId,
      doctorName: nombreVisibleMedico(f.firstName, f.lastName),
      cmpNumber: f.cmpNumber,
      specialtyId: f.specialtyId,
      specialtyName: f.specialtyName,
      dayOfWeek: f.dayOfWeek,
      startTime: f.startTime,
      endTime: f.endTime,
      slotDurationMinutes: f.slotDurationMinutes,
      consultorio: f.consultorio,
    }));
  }

  async findAllSchedules(filter?: {
    specialtyId?: string | undefined;
    doctorId?: string | undefined;
    dayOfWeek?: number | undefined;
  }): Promise<DoctorScheduleData[]> {
    // Solo horarios vigentes: uno desactivado no se lista ni bloquea uno nuevo.
    const condiciones = [eq(doctorSchedules.active, true)];
    if (filter?.specialtyId) {
      condiciones.push(eq(doctors.specialtyId, filter.specialtyId));
    }
    if (filter?.doctorId) {
      condiciones.push(eq(doctors.id, filter.doctorId));
    }
    if (filter?.dayOfWeek) {
      condiciones.push(eq(doctorSchedules.dayOfWeek, filter.dayOfWeek));
    }

    const filas = await this.db
      .select({
        scheduleId: doctorSchedules.id,
        doctorId: doctors.id,
        firstName: users.firstName,
        lastName: users.lastName,
        cmpNumber: doctors.cmpNumber,
        specialtyId: specialties.id,
        specialtyName: specialties.name,
        dayOfWeek: doctorSchedules.dayOfWeek,
        startTime: doctorSchedules.startTime,
        endTime: doctorSchedules.endTime,
        slotDurationMinutes: doctorSchedules.slotDurationMinutes,
        consultorio: doctorSchedules.consultorio,
      })
      .from(doctorSchedules)
      .innerJoin(doctors, eq(doctorSchedules.doctorId, doctors.id))
      .innerJoin(users, eq(doctors.userId, users.id))
      .innerJoin(specialties, eq(doctors.specialtyId, specialties.id))
      .where(condiciones.length > 0 ? and(...condiciones) : undefined)
      .orderBy(desc(doctorSchedules.createdAt));

    return filas.map((f) => ({
      scheduleId: f.scheduleId,
      doctorId: f.doctorId,
      doctorName: nombreVisibleMedico(f.firstName, f.lastName),
      cmpNumber: f.cmpNumber,
      specialtyId: f.specialtyId,
      specialtyName: f.specialtyName,
      dayOfWeek: f.dayOfWeek,
      startTime: f.startTime,
      endTime: f.endTime,
      slotDurationMinutes: f.slotDurationMinutes,
      consultorio: f.consultorio,
    }));
  }

  async createSchedule(schedule: {
    id: string;
    doctorId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    consultorio: string;
    active: boolean;
  }): Promise<void> {
    await this.db.insert(doctorSchedules).values({
      id: schedule.id,
      doctorId: schedule.doctorId,
      dayOfWeek: schedule.dayOfWeek,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      slotDurationMinutes: schedule.slotDurationMinutes,
      consultorio: schedule.consultorio,
      active: schedule.active,
    });
  }

  async deactivateSchedule(scheduleId: string, doctorId: string): Promise<boolean> {
    const filas = await this.db
      .update(doctorSchedules)
      .set({ active: false })
      .where(
        and(
          eq(doctorSchedules.id, scheduleId),
          eq(doctorSchedules.doctorId, doctorId),
          eq(doctorSchedules.active, true),
        ),
      )
      .returning({ id: doctorSchedules.id });
    return filas.length > 0;
  }

  async findOccupiedSlots(doctorId: string, dateFrom: Date, dateTo: Date): Promise<Date[]> {
    const filas = await this.db
      .select({ dateTime: appointments.dateTime })
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, doctorId),
          gte(appointments.dateTime, dateFrom),
          lte(appointments.dateTime, dateTo),
          notInArray(appointments.status, ['CANCELADA', 'CANCELADA_HOSPITAL']),
        ),
      );

    return filas.map((f) => new Date(f.dateTime));
  }

  async createScheduleBlock(block: {
    id: string;
    doctorId: string;
    date: string;
    reason: string;
    blockedByUserId: string;
  }): Promise<void> {
    await this.db.insert(doctorScheduleBlocks).values({
      id: block.id,
      doctorId: block.doctorId,
      date: block.date,
      reason: block.reason,
      blockedByUserId: block.blockedByUserId,
      active: true,
    });
  }

  async unblockSchedule(doctorId: string, date: string, unblockedByUserId: string): Promise<boolean> {
    await this.db
      .update(doctorScheduleBlocks)
      .set({
        active: false,
        unblockedAt: new Date(),
        unblockedByUserId,
      })
      .where(
        and(
          eq(doctorScheduleBlocks.doctorId, doctorId),
          eq(doctorScheduleBlocks.date, date),
          eq(doctorScheduleBlocks.active, true),
        ),
      );
    return true;
  }

  async isDoctorBlockedOnDate(doctorId: string, date: string): Promise<boolean> {
    const filas = await this.db
      .select({ id: doctorScheduleBlocks.id })
      .from(doctorScheduleBlocks)
      .where(
        and(
          eq(doctorScheduleBlocks.doctorId, doctorId),
          eq(doctorScheduleBlocks.date, date),
          eq(doctorScheduleBlocks.active, true),
        ),
      )
      .limit(1);

    return filas.length > 0;
  }

  async findActiveScheduleBlocks(doctorId: string, dateFrom?: string, dateTo?: string): Promise<ScheduleBlockData[]> {
    const condiciones = [
      eq(doctorScheduleBlocks.doctorId, doctorId),
      eq(doctorScheduleBlocks.active, true),
    ];
    if (dateFrom) {
      condiciones.push(gte(doctorScheduleBlocks.date, dateFrom));
    }
    if (dateTo) {
      condiciones.push(lte(doctorScheduleBlocks.date, dateTo));
    }

    const filas = await this.db
      .select()
      .from(doctorScheduleBlocks)
      .where(and(...condiciones));

    return filas.map((f) => ({
      id: f.id,
      doctorId: f.doctorId,
      date: f.date,
      reason: f.reason,
      blockedByUserId: f.blockedByUserId,
      active: f.active,
      createdAt: f.createdAt,
      unblockedAt: f.unblockedAt,
      unblockedByUserId: f.unblockedByUserId,
    }));
  }
}
