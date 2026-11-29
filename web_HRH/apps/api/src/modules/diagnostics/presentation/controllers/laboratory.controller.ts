import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  ListServiceResultsQuerySchema,
  RectifyLabResultSchema,
  UploadLabResultSchema,
  type DiagnosticResultItem,
  type RectifyDiagnosticResultResponse,
  type UploadLabResultResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { RequirePermission } from '../../../identity/presentation/decorators/require-permission.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { CargarResultadoLaboratorioUseCase } from '../../application/use-cases/cargar-resultado-laboratorio.usecase';
import { ListarResultadosServicioUseCase } from '../../application/use-cases/listar-resultados-servicio.usecase';
import { RectificarResultadoDiagnosticoUseCase } from '../../application/use-cases/rectificar-resultado.usecase';
import { parsearMultipartLaboratorio } from '../multipart/diagnostics-multipart.parser';

@Controller('diagnostics/laboratory')
@Roles('LABORATORIO')
@RequirePermission('lab_result:write')
export class LaboratoryController {
  constructor(
    @Inject(CargarResultadoLaboratorioUseCase)
    private readonly useCase: CargarResultadoLaboratorioUseCase,
    @Inject(RectificarResultadoDiagnosticoUseCase)
    private readonly rectificarUseCase: RectificarResultadoDiagnosticoUseCase,
    @Inject(ListarResultadosServicioUseCase)
    private readonly listarServicioUseCase: ListarResultadosServicioUseCase,
  ) {}

  @Get('results')
  async listarResultados(
    @Query('status') status?: string,
    @Query('patientDocument') patientDocument?: string,
  ): Promise<DiagnosticResultItem[]> {
    const parse = ListServiceResultsQuerySchema.safeParse({
      ...(status !== undefined && status !== '' ? { status } : {}),
      ...(patientDocument !== undefined && patientDocument.trim() !== ''
        ? { patientDocument: patientDocument.trim() }
        : {}),
    });
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Filtros de consulta de laboratorio inválidos.',
      );
    }

    return await this.listarServicioUseCase.ejecutar('LABORATORIO', parse.data);
  }

  @Post('results')
  @HttpCode(HttpStatus.CREATED)
  async cargarResultado(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<UploadLabResultResponse> {
    const { campos, archivoPdf } = await parsearMultipartLaboratorio(req);

    const parse = UploadLabResultSchema.safeParse(campos);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de resultado de laboratorio inválidos.',
      );
    }

    const ipOrigin = req.ip ?? '127.0.0.1';
    return await this.useCase.ejecutar(
      parse.data,
      archivoPdf.buffer,
      archivoPdf.fileName,
      usuario.id,
      ipOrigin,
      archivoPdf.sha256Hex,
    );
  }

  @Put('results/:id/file')
  @HttpCode(HttpStatus.OK)
  async rectificarArchivo(
    @Param('id') id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<RectifyDiagnosticResultResponse> {
    const { campos, archivoPdf } = await parsearMultipartLaboratorio(req);

    const parse = RectifyLabResultSchema.safeParse(campos);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de rectificación de laboratorio inválidos.',
      );
    }

    const ipOrigin = req.ip ?? '127.0.0.1';
    return await this.rectificarUseCase.ejecutar({
      resultId: id,
      expectedServiceType: 'LABORATORIO',
      expectedVersion: parse.data.expectedVersion,
      reportPdfBuffer: archivoPdf.buffer,
      reportFileName: archivoPdf.fileName,
      precomputedReportSha256: archivoPdf.sha256Hex,
      actorUserId: usuario.id,
      actorRoles: usuario.roles,
      ipOrigin,
    });
  }
}
