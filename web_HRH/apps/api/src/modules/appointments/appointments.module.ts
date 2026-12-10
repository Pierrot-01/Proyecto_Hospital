import { AgendaDrizzleUnitOfWork } from './infrastructure/persistence/agenda-unit-of-work';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../shared/database/database.module';
import { RedisModule } from '../../shared/redis/redis.module';
import { IdentityModule } from '../identity/identity.module';
import { AUDITORIA_SERVICE } from '../identity/application/ports/tokens';
import { AvailabilityController } from './presentation/controllers/availability.controller';
import { AppointmentsController } from './presentation/controllers/appointments.controller';
import { SpecialtiesController } from './presentation/controllers/specialties.controller';
import { DoctorsController } from './presentation/controllers/doctors.controller';
import { AdminSchedulesController } from './presentation/controllers/admin-schedules.controller';
import { DoctorSchedulesController } from './presentation/controllers/doctor-schedules.controller';
import { GestionarMiAgendaUseCase } from './application/use-cases/gestionar-mi-agenda.usecase';
import { ConsultarDisponibilidadUseCase } from './application/use-cases/consultar-disponibilidad.usecase';
import { ReservarCitaUseCase } from './application/use-cases/reservar-cita.usecase';
import { CancelarCitaUseCase } from './application/use-cases/cancelar-cita.usecase';
import { ListarCitasPacienteUseCase } from './application/use-cases/listar-citas-paciente.usecase';
import { ObtenerTicketCitaUseCase } from './application/use-cases/obtener-ticket-cita.usecase';
import { GestionarEspecialidadesUseCase } from './application/use-cases/gestionar-especialidades.usecase';
import { VincularMedicoUseCase } from './application/use-cases/vincular-medico.usecase';
import { ConfigurarAgendaSemanalUseCase } from './application/use-cases/configurar-agenda-semanal.usecase';
import { BloquearAgendaFuerzaMayorUseCase } from './application/use-cases/bloquear-agenda-fuerza-mayor.usecase';
import { DesbloquearAgendaUseCase } from './application/use-cases/desbloquear-agenda.usecase';
import { CitaDrizzleRepository } from './infrastructure/persistence/cita.drizzle-repository';
import { HorarioDrizzleRepository } from './infrastructure/persistence/horario.drizzle-repository';
import { RedisDistributedLockAdapter } from './infrastructure/concurrency/redis-distributed-lock.adapter';

@Module({
  imports: [DatabaseModule, RedisModule, IdentityModule],
  controllers: [
    AvailabilityController,
    AppointmentsController,
    SpecialtiesController,
    DoctorsController,
    AdminSchedulesController,
    DoctorSchedulesController,
  ],
  providers: [
    { provide: 'AgendaUnitOfWork', useClass: AgendaDrizzleUnitOfWork },
    // Repositorios y adaptadores
    { provide: 'CitaRepository', useClass: CitaDrizzleRepository },
    { provide: 'DisponibilidadRepository', useClass: HorarioDrizzleRepository },
    { provide: 'DistributedLockPort', useClass: RedisDistributedLockAdapter },
    { provide: 'AuditoriaServicePort', useExisting: AUDITORIA_SERVICE },

    // Casos de uso
    ConsultarDisponibilidadUseCase,
    ReservarCitaUseCase,
    CancelarCitaUseCase,
    ListarCitasPacienteUseCase,
    ObtenerTicketCitaUseCase,
    GestionarEspecialidadesUseCase,
    VincularMedicoUseCase,
    ConfigurarAgendaSemanalUseCase,
    GestionarMiAgendaUseCase,
    BloquearAgendaFuerzaMayorUseCase,
    DesbloquearAgendaUseCase,
  ],
  exports: [
    'CitaRepository',
    'DisponibilidadRepository',
    ConsultarDisponibilidadUseCase,
    ReservarCitaUseCase,
    CancelarCitaUseCase,
    ListarCitasPacienteUseCase,
    ObtenerTicketCitaUseCase,
    GestionarEspecialidadesUseCase,
    VincularMedicoUseCase,
    ConfigurarAgendaSemanalUseCase,
    BloquearAgendaFuerzaMayorUseCase,
    DesbloquearAgendaUseCase,
  ],
})
export class AppointmentsModule {}
