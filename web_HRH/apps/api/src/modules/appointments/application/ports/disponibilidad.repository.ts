export interface DoctorScheduleData {
  scheduleId: string;
  doctorId: string;
  doctorName: string;
  cmpNumber: string;
  specialtyId: string;
  specialtyName: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  consultorio: string;
}

export interface DoctorData {
  id: string;
  userId: string;
  fullName: string;
  cmpNumber: string;
  rneNumber?: string | null | undefined;
  specialtyId: string;
  specialtyName: string;
  /** Código estable de la especialidad (p. ej. RADIOLOGIA); decide qué estudios informa. */
  specialtyCode?: string;
  active?: boolean;
}

export interface ScheduleBlockData {
  id: string;
  doctorId: string;
  date: string; // "YYYY-MM-DD"
  reason: string;
  blockedByUserId: string;
  active: boolean;
  createdAt?: Date;
  unblockedAt?: Date | null | undefined;
  unblockedByUserId?: string | null | undefined;
}

export interface SpecialtyData {
  id: string;
  code: string;
  name: string;
  description: string;
  active?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DisponibilidadRepository {
  findSpecialtyById(id: string): Promise<SpecialtyData | null>;
  findSpecialtyByCode(code: string): Promise<SpecialtyData | null>;
  listSpecialties(onlyActive?: boolean): Promise<SpecialtyData[]>;
  createSpecialty(specialty: {
    id: string;
    code: string;
    name: string;
    description: string;
    active: boolean;
  }): Promise<void>;
  updateSpecialty(
    id: string,
    datos: { name?: string | undefined; description?: string | undefined; active?: boolean | undefined },
  ): Promise<void>;

  findDoctorById(id: string): Promise<DoctorData | null>;
  findDoctorByUserId(userId: string): Promise<DoctorData | null>;
  findDoctorByCmp(cmp: string): Promise<DoctorData | null>;
  listDoctors(filter?: { specialtyId?: string | undefined; onlyActive?: boolean | undefined }): Promise<DoctorData[]>;
  createDoctor(doctor: {
    id: string;
    userId: string;
    specialtyId: string;
    cmpNumber: string;
    rneNumber?: string | null | undefined;
    active: boolean;
  }): Promise<void>;

  findSchedules(filter: {
    specialtyId?: string | undefined;
    doctorId?: string | undefined;
    dayOfWeek?: number | undefined;
  }): Promise<DoctorScheduleData[]>;
  findAllSchedules(filter?: {
    specialtyId?: string | undefined;
    doctorId?: string | undefined;
    dayOfWeek?: number | undefined;
  }): Promise<DoctorScheduleData[]>;
  createSchedule(schedule: {
    id: string;
    doctorId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    consultorio: string;
    active: boolean;
  }): Promise<void>;
  /** Desactiva un horario del médico indicado. Devuelve false si no existe o ya estaba inactivo. */
  deactivateSchedule(scheduleId: string, doctorId: string): Promise<boolean>;
  findOccupiedSlots(doctorId: string, dateFrom: Date, dateTo: Date): Promise<Date[]>;
  createScheduleBlock(block: {
    id: string;
    doctorId: string;
    date: string;
    reason: string;
    blockedByUserId: string;
  }): Promise<void>;
  unblockSchedule(doctorId: string, date: string, unblockedByUserId: string): Promise<boolean>;
  isDoctorBlockedOnDate(doctorId: string, date: string): Promise<boolean>;
  findActiveScheduleBlocks(doctorId: string, dateFrom?: string, dateTo?: string): Promise<ScheduleBlockData[]>;
}
