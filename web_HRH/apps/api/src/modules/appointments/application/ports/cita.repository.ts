import type { Cita } from '../../domain/entities/cita';

export interface FiltroCitasPaciente {
  patientId: string;
  status?: string | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  page: number;
  pageSize: number;
}

export interface CitaRepository {
  save(cita: Cita): Promise<void>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Cita | null>;
  findByCode(code: string): Promise<Cita | null>;
  findByPatientId(filtro: FiltroCitasPaciente): Promise<{ items: Cita[]; total: number }>;
  findActiveByPatientId(patientId: string): Promise<Cita[]>;
  findActiveByDoctorAndSlot(doctorId: string, dateTime: Date): Promise<Cita | null>;
  findActiveByDoctorAndDate(doctorId: string, dateFrom: Date, dateTo: Date): Promise<Cita[]>;
  cancelBatch(ids: string[], reason: string, cancelledByUserId: string): Promise<number>;
  getNextCodeSequence(): Promise<string>;
}
