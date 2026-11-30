import { Inject, Injectable } from '@nestjs/common';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import type { CitaRepository } from '../../../appointments/application/ports/cita.repository';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';

export interface ProximasCitasAsistenteResponse {
  requiereAutenticacion: boolean;
  mensaje: string;
  citas: Array<{
    codigo: string;
    especialidad: string;
    medico: string;
    consultorio: string;
    fechaHoraTexto: string;
  }>;
}

@Injectable()
export class ConsultarProximasCitasAsistenteUseCase {
  constructor(
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
    @Inject('CitaRepository')
    private readonly citaRepo: CitaRepository,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
  ) {}

  async ejecutar(actorUserId?: string): Promise<ProximasCitasAsistenteResponse> {
    if (!actorUserId) {
      return {
        requiereAutenticacion: true,
        mensaje:
          'Para consultar información sobre sus citas médicas programadas, debe iniciar sesión previamente con su documento de identidad y contraseña por motivos de confidencialidad y protección de datos de salud (Ley N° 29733).',
        citas: [],
      };
    }

    const paciente = await this.pacientePort.findByUserId(actorUserId);
    if (!paciente) {
      return {
        requiereAutenticacion: false,
        mensaje:
          'Su cuenta de usuario no se encuentra vinculada a un registro de paciente activo en el hospital.',
        citas: [],
      };
    }

    const ahora = new Date();
    const citasActivas = await this.citaRepo.findActiveByPatientId(paciente.id);
    const proximas = citasActivas
      .filter((c) => c.estado === 'RESERVADA' && c.fechaHora.getTime() >= ahora.getTime())
      .sort((a, b) => a.fechaHora.getTime() - b.fechaHora.getTime());

    if (proximas.length === 0) {
      return {
        requiereAutenticacion: false,
        mensaje:
          'Estimado(a) paciente, no tiene citas médicas programadas pendientes en el Hospital Regional de Ayacucho. Puede programar una nueva cita desde el botón de reserva o en ventanillas de Admisión.',
        citas: [],
      };
    }

    const especialidades = await this.dispRepo.listSpecialties();
    const mapEsp = new Map(especialidades.map((e) => [e.id, e.name]));

    const items = [];
    for (const c of proximas) {
      const doctor = await this.dispRepo.findDoctorById(c.medicoId);
      const espNombre = mapEsp.get(c.especialidadId) ?? 'Especialidad Médica';
      const medicoNombre = doctor?.fullName ?? 'Médico Asignado';

      const fechaHoraTexto = c.fechaHora.toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        dateStyle: 'full',
        timeStyle: 'short',
      });

      items.push({
        codigo: c.codigo,
        especialidad: espNombre,
        medico: medicoNombre,
        consultorio: c.consultorio,
        fechaHoraTexto,
      });
    }

    const lineas = items.map(
      (it) =>
        `• Cita ${it.codigo}: ${it.especialidad} con ${it.medico} en ${it.consultorio}. Fecha: ${it.fechaHoraTexto}.`,
    );

    return {
      requiereAutenticacion: false,
      mensaje: `Estimado(a) paciente, tiene programada(s) la(s) siguiente(s) cita(s) en el hospital:\n\n${lineas.join('\n')}`,
      citas: items,
    };
  }
}
