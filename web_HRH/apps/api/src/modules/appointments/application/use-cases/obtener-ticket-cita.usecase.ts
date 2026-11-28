import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import type { AppointmentTicket } from '@hhrh/contracts';
import type { CitaRepository } from '../ports/cita.repository';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';

@Injectable()
export class ObtenerTicketCitaUseCase {
  constructor(
    @Inject('CitaRepository')
    private readonly citaRepo: CitaRepository,
    @Inject('DisponibilidadRepository')
    private readonly disponibilidadRepo: DisponibilidadRepository,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
  ) {}

  async execute(appointmentId: string): Promise<AppointmentTicket> {
    const cita = await this.citaRepo.findById(appointmentId);

    if (!cita) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'La cita médica solicitada no fue encontrada.',
      );
    }

    const doctor = await this.disponibilidadRepo.findDoctorById(cita.medicoId);
    const especialidad = await this.disponibilidadRepo.findSpecialtyById(cita.especialidadId);
    const pacienteFila = await this.pacientePort.findById(cita.pacienteId);

    const pacienteNombre = pacienteFila
      ? `${pacienteFila.firstName} ${pacienteFila.lastName}`
      : 'Paciente Las Mercedes';

    const fechaObj = cita.fechaHora;
    const dateFormatted = fechaObj.toISOString().split('T')[0] ?? '';
    const timeFormatted = fechaObj.toISOString().split('T')[1]?.substring(0, 5) ?? '';

    return {
      appointmentId: cita.id,
      ticketCode: cita.codigo,
      hospitalName: 'Hospital Regional Docente de Las Mercedes - Chiclayo',
      patient: {
        id: cita.pacienteId,
        fullName: pacienteNombre,
        documentType: pacienteFila?.documentType ?? 'DNI',
        documentNumber: pacienteFila?.documentNumber ?? '00000000',
      },
      doctor: {
        id: cita.medicoId,
        fullName: doctor?.fullName ?? 'Médico Asignado',
        cmpNumber: doctor?.cmpNumber ?? 'CMP-00000',
        specialty: especialidad?.name ?? 'Medicina General',
      },
      schedule: {
        dateTime: cita.fechaHora.toISOString(),
        dateFormatted,
        timeFormatted,
        consultorio: cita.consultorio,
      },
      bookingChannel: cita.canalReserva,
      issuedAt: new Date().toISOString(),
      instructions: [
        'Presentarse con su DNI físico 15 minutos antes de la hora indicada.',
        'Tolerancia máxima de 10 minutos. Pasado este tiempo, el turno se considerará ausente y se atenderá al siguiente paciente.',
        'Acudir directamente al consultorio asignado indicado en este boleto.',
        'En caso de no poder asistir, cancele con al menos 24 horas de anticipación por la web.',
      ],
      qrPayload: `HHRH|CIT|${cita.codigo}|${cita.pacienteId}|${cita.fechaHora.toISOString()}`,
    };
  }
}
