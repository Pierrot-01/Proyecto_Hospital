import { Inject, Injectable } from '@nestjs/common';
import { PoliticaCancelacionCita } from '../../domain/policies/politica-cancelacion';
import type { CitaRepository } from '../ports/cita.repository';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';

export interface ListarCitasPacienteInput {
  patientId: string;
  status?: string | undefined;
  page: number;
  pageSize: number;
  actorRoles: string[];
}

export interface CitaListItemDto {
  id: string;
  code: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  specialtyId: string;
  specialtyName: string;
  dateTime: string;
  status: string;
  consultorio: string;
  bookingChannel: string;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  canCancel: boolean;
}

export interface ListarCitasResultado {
  items: CitaListItemDto[];
  page: number;
  pageSize: number;
  total: number;
}

@Injectable()
export class ListarCitasPacienteUseCase {
  constructor(
    @Inject('CitaRepository')
    private readonly citaRepo: CitaRepository,
    @Inject('DisponibilidadRepository')
    private readonly disponibilidadRepo: DisponibilidadRepository,
  ) {}

  async execute(input: ListarCitasPacienteInput): Promise<ListarCitasResultado> {
    const { items, total } = await this.citaRepo.findByPatientId({
      patientId: input.patientId,
      status: input.status,
      page: input.page,
      pageSize: input.pageSize,
    });

    const now = new Date();
    const esPersonalHospitalario = input.actorRoles.some((r) =>
      ['AGENTE_ADMISION', 'ADMINISTRADOR'].includes(r),
    );

    const mappedItems: CitaListItemDto[] = [];

    for (const cita of items) {
      const doctor = await this.disponibilidadRepo.findDoctorById(cita.medicoId);
      const especialidad = await this.disponibilidadRepo.findSpecialtyById(cita.especialidadId);

      const evaluacionCancelacion = cita.estaActiva()
        ? PoliticaCancelacionCita.evaluar(cita.fechaHora, now, esPersonalHospitalario)
        : { permitida: false };

      mappedItems.push({
        id: cita.id,
        code: cita.codigo,
        patientId: cita.pacienteId,
        doctorId: cita.medicoId,
        doctorName: doctor?.fullName ?? 'Médico asignado del Hospital Regional de Ayacucho',
        specialtyId: cita.especialidadId,
        specialtyName: especialidad?.name ?? 'Especialidad Médica',
        dateTime: cita.fechaHora.toISOString(),
        status: cita.estado,
        consultorio: cita.consultorio,
        bookingChannel: cita.canalReserva,
        cancellationReason: cita.motivoCancelacion ?? null,
        cancelledAt: cita.canceladoEn ? cita.canceladoEn.toISOString() : null,
        createdAt: cita.creadoEn.toISOString(),
        canCancel: evaluacionCancelacion.permitida,
      });
    }

    return {
      items: mappedItems,
      page: input.page,
      pageSize: input.pageSize,
      total,
    };
  }
}
