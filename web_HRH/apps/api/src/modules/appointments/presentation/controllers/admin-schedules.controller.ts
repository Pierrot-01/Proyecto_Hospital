import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
} from '@nestjs/common';
import {
  BlockScheduleSchema,
  ConfigureScheduleSchema,
  ListSchedulesQuerySchema,
  type BlockScheduleResponse,
  type ScheduleResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { ConfigurarAgendaSemanalUseCase } from '../../application/use-cases/configurar-agenda-semanal.usecase';
import { BloquearAgendaFuerzaMayorUseCase } from '../../application/use-cases/bloquear-agenda-fuerza-mayor.usecase';
import {
  DesbloquearAgendaUseCase,
  type UnblockScheduleResponse,
} from '../../application/use-cases/desbloquear-agenda.usecase';

@Controller('admin/schedules')
@Roles('ADMINISTRADOR')
export class AdminSchedulesController {
  constructor(
    @Inject(ConfigurarAgendaSemanalUseCase)
    private readonly configurarAgenda: ConfigurarAgendaSemanalUseCase,
    @Inject(BloquearAgendaFuerzaMayorUseCase)
    private readonly bloquearAgenda: BloquearAgendaFuerzaMayorUseCase,
    @Inject(DesbloquearAgendaUseCase)
    private readonly desbloquearAgenda: DesbloquearAgendaUseCase,
  ) {}

  @Get()
  async listar(@Query() query: unknown): Promise<ScheduleResponse[]> {
    const parse = ListSchedulesQuerySchema.safeParse(query);
    const filtros = parse.success ? parse.data : undefined;
    return await this.configurarAgenda.listar(filtros);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async crear(
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ScheduleResponse> {
    const parse = ConfigureScheduleSchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de configuración de agenda inválidos.',
      );
    }
    return await this.configurarAgenda.ejecutar(parse.data, usuario.id);
  }

  @Post('block')
  @HttpCode(HttpStatus.OK)
  async bloquear(
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<BlockScheduleResponse> {
    const parse = BlockScheduleSchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de bloqueo de agenda inválidos.',
      );
    }
    return await this.bloquearAgenda.ejecutar(parse.data, usuario.id);
  }

  @Post('unblock')
  @HttpCode(HttpStatus.OK)
  async desbloquear(
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<UnblockScheduleResponse> {
    const payload = body as Record<string, unknown>;
    const doctorId = typeof payload?.doctorId === 'string' ? payload.doctorId.trim() : '';
    const date = typeof payload?.date === 'string' ? payload.date.trim() : '';

    if (!doctorId || !date) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Los campos doctorId y date son obligatorios para desbloquear la agenda.',
      );
    }

    return await this.desbloquearAgenda.ejecutar({ doctorId, date }, usuario.id);
  }
}
