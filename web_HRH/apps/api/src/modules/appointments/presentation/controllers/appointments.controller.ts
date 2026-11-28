import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { and, eq, gt, isNotNull, lte } from 'drizzle-orm';
import {
  BookAppointmentInputSchema,
  CancelAppointmentInputSchema,
  type AppointmentResponse,
  type AppointmentStatus,
  type AppointmentTicket,
  type BookAppointmentInput,
  type BookingChannel,
  type CancelAppointmentInput,
  type PaginatedAppointmentsResponse,
} from '@hhrh/contracts';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import {
  patients,
  representations,
  representationScopes,
} from '../../../identity/infrastructure/persistence/schema';
import { ReservarCitaUseCase } from '../../application/use-cases/reservar-cita.usecase';
import { CancelarCitaUseCase } from '../../application/use-cases/cancelar-cita.usecase';
import { ListarCitasPacienteUseCase } from '../../application/use-cases/listar-citas-paciente.usecase';
import { ObtenerTicketCitaUseCase } from '../../application/use-cases/obtener-ticket-cita.usecase';
import type { CitaRepository } from '../../application/ports/cita.repository';

@Controller('appointments')
export class AppointmentsController {
  constructor(
    @Inject(ReservarCitaUseCase) private readonly reservarCita: ReservarCitaUseCase,
    @Inject(CancelarCitaUseCase) private readonly cancelarCita: CancelarCitaUseCase,
    @Inject(ListarCitasPacienteUseCase) private readonly listarCitas: ListarCitasPacienteUseCase,
    @Inject(ObtenerTicketCitaUseCase) private readonly obtenerTicket: ObtenerTicketCitaUseCase,
    @Inject(DRIZZLE)
    private readonly db: Database,
    @Inject('CitaRepository')
    private readonly citaRepo: CitaRepository,
  ) {}

  private async verificarAccesoPaciente(
    usuario: UsuarioAutenticado,
    pacienteId: string,
  ): Promise<void> {
    const esAdmision = usuario.roles.includes('AGENTE_ADMISION');
    if (esAdmision) {
      return;
    }

    // Comprobar si el usuario es el titular asociado a esta ficha de paciente
    const [miFicha] = await this.db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.id, pacienteId), eq(patients.userId, usuario.id)))
      .limit(1);

    if (miFicha) {
      return;
    }

    // Comprobar si el usuario es un representante activo vigente con alcance CITAS
    // Exigencia estricta de intervalo [startsAt, endsAt) sin valores nulos ni tolerancias arbitrarias
    const ahora = new Date();
    const [repValida] = await this.db
      .select({ id: representations.id })
      .from(representations)
      .innerJoin(
        representationScopes,
        eq(representationScopes.representationId, representations.id),
      )
      .where(
        and(
          eq(representations.patientId, pacienteId),
          eq(representations.representativeUserId, usuario.id),
          eq(representations.status, 'ACTIVA'),
          eq(representationScopes.scopeCode, 'CITAS'),
          isNotNull(representations.startsAt),
          isNotNull(representations.endsAt),
          lte(representations.startsAt, ahora),
          gt(representations.endsAt, ahora),
        ),
      )
      .limit(1);

    if (repValida) {
      return;
    }

    // Conforme a FR-014: Responder con mensaje genérico de no encontrado ante recursos no autorizados
    throw new AppException(
      ERRORES.NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'La cita médica o recurso solicitado no fue encontrado.',
    );
  }

  private async resolverPacienteId(
    usuario: UsuarioAutenticado,
    patientIdSolicitado?: string,
  ): Promise<string> {
    const esAdmision = usuario.roles.includes('AGENTE_ADMISION');

    if (esAdmision) {
      if (patientIdSolicitado) {
        return patientIdSolicitado;
      }
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Debe especificar el identificador de paciente (patientId).',
      );
    }

    if (!patientIdSolicitado) {
      const [miFicha] = await this.db
        .select({ id: patients.id })
        .from(patients)
        .where(eq(patients.userId, usuario.id))
        .limit(1);

      if (!miFicha) {
        throw new AppException(
          ERRORES.NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'No se encontró una ficha de paciente asociada a la cuenta actual.',
        );
      }
      return miFicha.id;
    }

    await this.verificarAccesoPaciente(usuario, patientIdSolicitado);
    return patientIdSolicitado;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION')
  async book(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() body: BookAppointmentInput,
    @Req() req: FastifyRequest,
  ): Promise<{ id: string; code: string; status: string; dateTime: string }> {
    let validado: BookAppointmentInput;
    try {
      validado = BookAppointmentInputSchema.parse(body);
    } catch (error) {
      if (
        error instanceof ZodError ||
        (typeof error === 'object' && error !== null && (error as { name?: string }).name === 'ZodError')
      ) {
        const issues = (error as ZodError).issues ?? [];
        throw new AppException(
          ERRORES.VALIDATION_ERROR,
          HttpStatus.UNPROCESSABLE_ENTITY,
          issues[0]?.message ?? 'Los datos de la reserva contienen valores inválidos.',
          issues.map((i: { path: (string | number)[]; message: string }) => ({
            field: i.path.join('.') || '_',
            message: i.message,
          })),
        );
      }
      throw error;
    }
    const patientId = await this.resolverPacienteId(usuario, validado.patientId);

    const ip = req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'];

    const resultado = await this.reservarCita.execute({
      patientId,
      doctorId: validado.doctorId,
      specialtyId: validado.specialtyId,
      dateTime: validado.dateTime,
      bookingChannel: validado.bookingChannel,
      actorUserId: usuario.id,
      actorRoles: usuario.roles,
      ipOrigin: ip,
      userAgent,
    });

    return {
      id: resultado.id,
      code: resultado.code,
      status: resultado.status,
      dateTime: resultado.dateTime,
    };
  }

  @Get()
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION')
  async list(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query('patientId') patientIdQuery?: string,
    @Query('status') statusQuery?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ): Promise<PaginatedAppointmentsResponse> {
    const patientId = await this.resolverPacienteId(usuario, patientIdQuery);
    const page = Math.max(1, Number(pageRaw) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(pageSizeRaw) || 10));

    const resultado = await this.listarCitas.execute({
      patientId,
      status: statusQuery,
      page,
      pageSize,
      actorRoles: usuario.roles,
    });

    const [pacienteFila] = await this.db
      .select({
        firstName: patients.firstName,
        lastName: patients.lastName,
        documentType: patients.documentType,
        documentNumber: patients.documentNumber,
      })
      .from(patients)
      .where(eq(patients.id, patientId))
      .limit(1);

    const nombrePaciente = pacienteFila
      ? `${pacienteFila.firstName} ${pacienteFila.lastName}`.trim()
      : 'Paciente no registrado';
    const documentoPaciente = pacienteFila
      ? `${pacienteFila.documentType} ${pacienteFila.documentNumber}`.trim()
      : 'SIN-DOC';

    const items: AppointmentResponse[] = resultado.items.map((item) => ({
      id: item.id,
      code: item.code,
      patientId: item.patientId,
      patientName: nombrePaciente,
      patientDocument: documentoPaciente,
      doctorId: item.doctorId,
      doctorName: item.doctorName,
      specialtyId: item.specialtyId,
      specialtyName: item.specialtyName,
      dateTime: item.dateTime,
      status: item.status as AppointmentStatus,
      consultorio: item.consultorio,
      bookingChannel: item.bookingChannel as BookingChannel,
      cancellationReason: item.cancellationReason ?? undefined,
      cancelledAt: item.cancelledAt ?? undefined,
      createdAt: item.createdAt,
      canCancel: item.canCancel,
    }));

    return {
      items,
      page: resultado.page,
      pageSize: resultado.pageSize,
      total: resultado.total,
    };
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION')
  async cancel(
    @Param('id') appointmentId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() body: CancelAppointmentInput,
    @Req() req: FastifyRequest,
  ): Promise<{ id: string; code: string; status: string; cancelledAt: string }> {
    const validado = CancelAppointmentInputSchema.parse(body);
    const cita = await this.citaRepo.findById(appointmentId);
    if (!cita) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'La cita médica solicitada no fue encontrada.',
      );
    }

    await this.verificarAccesoPaciente(usuario, cita.pacienteId);

    const ip = req.ip || '127.0.0.1';
    const userAgent = req.headers['user-agent'];

    const resultado = await this.cancelarCita.execute({
      appointmentId,
      reason: validado.reason,
      actorUserId: usuario.id,
      actorRoles: usuario.roles,
      ipOrigin: ip,
      userAgent,
    });

    return {
      id: resultado.id,
      code: resultado.code,
      status: resultado.status,
      cancelledAt: resultado.cancelledAt,
    };
  }

  @Get(':id/ticket')
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION')
  async getTicket(
    @Param('id') appointmentId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<AppointmentTicket> {
    const cita = await this.citaRepo.findById(appointmentId);
    if (!cita) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'La cita médica solicitada no fue encontrada.',
      );
    }

    await this.verificarAccesoPaciente(usuario, cita.pacienteId);

    return this.obtenerTicket.execute(appointmentId);
  }
}
