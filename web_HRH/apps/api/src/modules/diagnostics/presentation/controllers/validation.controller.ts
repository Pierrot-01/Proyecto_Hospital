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
import {
  ListPendingValidationQuerySchema,
  ValidateReportSchema,
  type DiagnosticResultItem,
  type PreviewValidationResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { RequirePermission } from '../../../identity/presentation/decorators/require-permission.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { ListarBandejaValidacionUseCase } from '../../application/use-cases/listar-bandeja-validacion.usecase';
import { AprobarResultadoUseCase } from '../../application/use-cases/aprobar-resultado.usecase';
import { RechazarResultadoUseCase } from '../../application/use-cases/rechazar-resultado.usecase';
import { PrevisualizarResultadoValidacionUseCase } from '../../application/use-cases/previsualizar-resultado-validacion.usecase';

@Controller('diagnostics/validation')
@Roles('VALIDADOR', 'MEDICO')
@RequirePermission('report:validate')
export class ValidationController {
  constructor(
    @Inject(ListarBandejaValidacionUseCase)
    private readonly listarBandeja: ListarBandejaValidacionUseCase,
    @Inject(AprobarResultadoUseCase)
    private readonly aprobarResultado: AprobarResultadoUseCase,
    @Inject(RechazarResultadoUseCase)
    private readonly rechazarResultado: RechazarResultadoUseCase,
    @Inject(PrevisualizarResultadoValidacionUseCase)
    private readonly previsualizarResultado: PrevisualizarResultadoValidacionUseCase,
  ) {}

  @Get('pending')
  async obtenerPendientes(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query('serviceType') serviceType?: string,
  ): Promise<DiagnosticResultItem[]> {
    const parse = ListPendingValidationQuerySchema.safeParse({
      ...(serviceType !== undefined ? { serviceType } : {}),
    });
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Filtro de tipo de servicio inválido.',
      );
    }
    return await this.listarBandeja.ejecutar(usuario.id, parse.data.serviceType);
  }

  @Get(':id/preview')
  @HttpCode(HttpStatus.OK)
  async previsualizar(
    @Param('id') id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<PreviewValidationResponse> {
    const ipOrigin = req.ip ?? '127.0.0.1';
    return await this.previsualizarResultado.ejecutar(id, usuario.id, usuario.roles, ipOrigin);
  }

  @Post(':id/validate')
  @HttpCode(HttpStatus.OK)
  async validar(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<DiagnosticResultItem> {
    const parse = ValidateReportSchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de validación médica inválidos.',
      );
    }

    const { action, expectedVersion, rejectionReason } = parse.data;
    const ipOrigin = req.ip ?? '127.0.0.1';

    if (action === 'APPROVE') {
      return await this.aprobarResultado.ejecutar(
        id,
        usuario.id,
        usuario.roles,
        ipOrigin,
        expectedVersion,
      );
    }

    return await this.rechazarResultado.ejecutar(
      id,
      rejectionReason ?? '',
      usuario.id,
      usuario.roles,
      ipOrigin,
      expectedVersion,
    );
  }
}
