import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ConfigureMyScheduleSchema,
  type MyDoctorProfile,
  type ScheduleResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { GestionarMiAgendaUseCase } from '../../application/use-cases/gestionar-mi-agenda.usecase';

/** El médico autenticado consulta su perfil y gestiona su propia agenda semanal. */
@Controller('doctor/me')
@Roles('MEDICO', 'VALIDADOR')
export class DoctorSchedulesController {
  constructor(@Inject(GestionarMiAgendaUseCase) private readonly agenda: GestionarMiAgendaUseCase) {}

  @Get()
  async perfil(@CurrentUser() usuario: UsuarioAutenticado): Promise<MyDoctorProfile> {
    return this.agenda.perfil(usuario.id);
  }

  @Get('schedules')
  async listar(@CurrentUser() usuario: UsuarioAutenticado): Promise<ScheduleResponse[]> {
    return this.agenda.listar(usuario.id);
  }

  @Post('schedules')
  @HttpCode(HttpStatus.CREATED)
  async agregar(
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ScheduleResponse> {
    const parse = ConfigureMyScheduleSchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos del horario inválidos.',
      );
    }
    return this.agenda.agregar(usuario.id, [...usuario.roles], parse.data);
  }

  @Delete('schedules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async quitar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<void> {
    await this.agenda.quitar(usuario.id, [...usuario.roles], id);
  }
}
