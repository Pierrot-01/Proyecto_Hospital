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
  RectifyImagingStudySchema,
  UploadImagingStudySchema,
  type DiagnosticResultItem,
  type RectifyDiagnosticResultResponse,
  type UploadImagingStudyResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { RequirePermission } from '../../../identity/presentation/decorators/require-permission.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { CargarEstudioImagenesUseCase } from '../../application/use-cases/cargar-estudio-imagenes.usecase';
import { ListarResultadosServicioUseCase } from '../../application/use-cases/listar-resultados-servicio.usecase';
import { RectificarResultadoDiagnosticoUseCase } from '../../application/use-cases/rectificar-resultado.usecase';
import { parsearMultipartImagenes } from '../multipart/diagnostics-multipart.parser';

@Controller('diagnostics/imaging')
@Roles('IMAGENES')
@RequirePermission('imaging_study:write')
export class ImagingController {
  constructor(
    @Inject(CargarEstudioImagenesUseCase)
    private readonly useCase: CargarEstudioImagenesUseCase,
    @Inject(RectificarResultadoDiagnosticoUseCase)
    private readonly rectificarUseCase: RectificarResultadoDiagnosticoUseCase,
    @Inject(ListarResultadosServicioUseCase)
    private readonly listarServicioUseCase: ListarResultadosServicioUseCase,
  ) {}

  @Get('studies')
  async listarEstudios(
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
        parse.error.issues[0]?.message ?? 'Filtros de consulta de imágenes inválidos.',
      );
    }

    return await this.listarServicioUseCase.ejecutar('IMAGENES', parse.data);
  }

  @Post('studies')
  @HttpCode(HttpStatus.CREATED)
  async cargarEstudio(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<UploadImagingStudyResponse> {
    const { campos, informePdf, imagenes } = await parsearMultipartImagenes(req);

    const parse = UploadImagingStudySchema.safeParse(campos);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de estudio radiológico inválidos.',
      );
    }

    const ipOrigin = req.ip ?? '127.0.0.1';
    return await this.useCase.ejecutar(
      parse.data,
      informePdf.buffer,
      informePdf.fileName,
      imagenes,
      usuario.id,
      ipOrigin,
      informePdf.sha256Hex,
    );
  }

  @Put('studies/:id/file')
  @HttpCode(HttpStatus.OK)
  async rectificarEstudio(
    @Param('id') id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<RectifyDiagnosticResultResponse> {
    const { campos, informePdf, imagenes, recibioPartesImagen } =
      await parsearMultipartImagenes(req);

    const parse = RectifyImagingStudySchema.safeParse(campos);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de rectificación radiológica inválidos.',
      );
    }

    const debeReemplazarImagenes =
      recibioPartesImagen || parse.data.replaceImages === true;

    const ipOrigin = req.ip ?? '127.0.0.1';
    return await this.rectificarUseCase.ejecutar({
      resultId: id,
      expectedServiceType: 'IMAGENES',
      expectedVersion: parse.data.expectedVersion,
      reportPdfBuffer: informePdf.buffer,
      reportFileName: informePdf.fileName,
      precomputedReportSha256: informePdf.sha256Hex,
      ...(debeReemplazarImagenes ? { imagenes } : {}),
      actorUserId: usuario.id,
      actorRoles: usuario.roles,
      ipOrigin,
    });
  }
}
