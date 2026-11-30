import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  RegisterPatientAtDeskRequestSchema,
  type RegisterPatientAtDeskRequest,
  type RegisterPatientAtDeskResponse,
} from '@hhrh/contracts';
import { ZodValidationPipe } from '../../../../shared/http/zod-validation.pipe';
import { RegistrarPacienteVentanillaUseCase } from '../../application/use-cases/registrar-paciente-ventanilla.usecase';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import { Roles } from '../decorators/roles.decorator';
import type { UsuarioAutenticado } from '../types/authenticated-user';

/** Spec 008 · HU-R1: registro asistido de pacientes en ventanilla (solo cuentas PACIENTE). */
@Controller('admission/patients')
@Roles('AGENTE_ADMISION')
@RequirePermission('patient:register')
export class AdmissionPatientsController {
  constructor(
    @Inject(RegistrarPacienteVentanillaUseCase)
    private readonly registrar: RegistrarPacienteVentanillaUseCase,
  ) {}

  @Post()
  @HttpCode(201)
  async registrarPaciente(
    @Body(new ZodValidationPipe(RegisterPatientAtDeskRequestSchema)) body: RegisterPatientAtDeskRequest,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() request: FastifyRequest,
  ): Promise<RegisterPatientAtDeskResponse> {
    const agente = request.headers['user-agent'];
    return this.registrar.execute({
      request: body,
      actorUserId: usuario.id,
      actorRoles: usuario.roles,
      ipOrigin: request.ip,
      userAgent: typeof agente === 'string' ? agente.slice(0, 400) : null,
    });
  }
}
