import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { and, eq, gt, lte } from 'drizzle-orm';
import {
  type AccessiblePatientContext,
  type AccessiblePatientContextsResponse,
  type DiagnosticResultItem,
  type DiagnosticServiceType,
  type DownloadResultResponse,
} from '@hhrh/contracts';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { IdentidadVerificadaGuard } from '../../../identity/presentation/guards/identidad-verificada.guard';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import {
  patients,
  representations,
  representationScopes,
} from '../../../identity/infrastructure/persistence/schema';
import { ListarResultadosPacienteUseCase } from '../../application/use-cases/listar-resultados-paciente.usecase';
import { GenerarUrlDescargaUseCase } from '../../application/use-cases/generar-url-descarga.usecase';
import {
  GenerarEnlaceDescargaAssetUseCase,
  type DownloadAssetResponse,
} from '../../application/use-cases/generar-enlace-descarga-asset.usecase';

/** Spec 008: pacientes y representantes necesitan identidad verificada (N2) para ver resultados. */
@Controller('diagnostics/results')
@UseGuards(IdentidadVerificadaGuard)
export class DeliveryController {
  constructor(
    @Inject(ListarResultadosPacienteUseCase)
    private readonly listarResultados: ListarResultadosPacienteUseCase,
    @Inject(GenerarUrlDescargaUseCase)
    private readonly generarUrl: GenerarUrlDescargaUseCase,
    @Inject(GenerarEnlaceDescargaAssetUseCase)
    private readonly generarUrlAsset: GenerarEnlaceDescargaAssetUseCase,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  private async verificarAccesoRepresentacion(
    usuario: UsuarioAutenticado,
    pacienteId: string,
  ): Promise<boolean> {
    // Excluir estrictamente roles sin autorización sobre informes clínicos (0006_seed_roles_permissions.sql)
    if (
      usuario.roles.includes('ADMINISTRADOR') ||
      usuario.roles.includes('AGENTE_ADMISION') ||
      usuario.roles.includes('AUDITOR')
    ) {
      return false;
    }

    const esClinico = usuario.roles.some((r) =>
      ['LABORATORIO', 'IMAGENES', 'VALIDADOR', 'MEDICO'].includes(r),
    );
    if (esClinico) return true;

    // Verificar si es el propio paciente titular (la cuenta debe existir y coincidir)
    const filaPaciente = await this.db
      .select({ id: patients.id, userId: patients.userId })
      .from(patients)
      .where(eq(patients.id, pacienteId))
      .limit(1);

    if (filaPaciente[0]?.userId && filaPaciente[0].userId === usuario.id) {
      return true;
    }

    // Verificar si es representante acreditado con alcance vigente de RESULTADOS
    if (usuario.roles.includes('REPRESENTANTE')) {
      const ahora = new Date();
      const filasRep = await this.db
        .select({ id: representations.id })
        .from(representations)
        .innerJoin(representationScopes, eq(representationScopes.representationId, representations.id))
        .where(
          and(
            eq(representations.representativeUserId, usuario.id),
            eq(representations.patientId, pacienteId),
            eq(representations.status, 'ACTIVA'),
            lte(representations.startsAt, ahora),
            gt(representations.endsAt, ahora),
            eq(representationScopes.scopeCode, 'RESULTADOS'),
          ),
        )
        .limit(1);

      if (filasRep.length > 0) {
        return true;
      }
    }

    return false;
  }

  @Get('contexts')
  @Roles('PACIENTE', 'REPRESENTANTE')
  async listarContextosAccesibles(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<AccessiblePatientContextsResponse> {
    if (
      usuario.roles.includes('ADMINISTRADOR') ||
      usuario.roles.includes('AGENTE_ADMISION') ||
      usuario.roles.includes('AUDITOR')
    ) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        'Los roles administrativos y de auditoría carecen de acceso a expedientes clínicos.',
      );
    }

    const contexts: AccessiblePatientContext[] = [];
    const vistos = new Set<string>();

    const propios = await this.db
      .select({
        id: patients.id,
        documentNumber: patients.documentNumber,
        firstName: patients.firstName,
        lastName: patients.lastName,
      })
      .from(patients)
      .where(eq(patients.userId, usuario.id));

    for (const p of propios) {
      if (vistos.has(p.id)) continue;
      vistos.add(p.id);
      contexts.push({
        patientId: p.id,
        documentNumber: p.documentNumber,
        fullName: `${p.firstName} ${p.lastName}`.trim(),
        relation: 'TITULAR',
        representationId: null,
        endsAt: null,
      });
    }

    if (usuario.roles.includes('REPRESENTANTE')) {
      const ahora = new Date();
      const representados = await this.db
        .select({
          patientId: patients.id,
          documentNumber: patients.documentNumber,
          firstName: patients.firstName,
          lastName: patients.lastName,
          representationId: representations.id,
          endsAt: representations.endsAt,
        })
        .from(representations)
        .innerJoin(representationScopes, eq(representationScopes.representationId, representations.id))
        .innerJoin(patients, eq(patients.id, representations.patientId))
        .where(
          and(
            eq(representations.representativeUserId, usuario.id),
            eq(representations.status, 'ACTIVA'),
            lte(representations.startsAt, ahora),
            gt(representations.endsAt, ahora),
            eq(representationScopes.scopeCode, 'RESULTADOS'),
          ),
        );

      for (const r of representados) {
        if (vistos.has(r.patientId)) continue;
        vistos.add(r.patientId);
        contexts.push({
          patientId: r.patientId,
          documentNumber: r.documentNumber,
          fullName: `${r.firstName} ${r.lastName}`.trim(),
          relation: 'REPRESENTADO',
          representationId: r.representationId,
          endsAt: r.endsAt ? r.endsAt.toISOString() : null,
        });
      }
    }

    return { contexts };
  }

  @Get('patient/:patientId')
  @Roles('PACIENTE', 'REPRESENTANTE', 'MEDICO', 'VALIDADOR', 'LABORATORIO', 'IMAGENES')
  async listarPorPaciente(
    @Param('patientId') patientId: string,
    @Query('serviceType') serviceType: DiagnosticServiceType | undefined,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<DiagnosticResultItem[]> {
    const tieneAcceso = await this.verificarAccesoRepresentacion(usuario, patientId);
    if (!tieneAcceso) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        'No cuenta con autorización ni representación legal activa sobre el paciente especificado.',
      );
    }

    return await this.listarResultados.ejecutar(patientId, usuario.roles, serviceType);
  }

  @Get(':id/download')
  @Roles('PACIENTE', 'REPRESENTANTE', 'MEDICO', 'VALIDADOR', 'LABORATORIO', 'IMAGENES')
  @HttpCode(HttpStatus.OK)
  async descargar(
    @Param('id') id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<DownloadResultResponse> {
    const ipOrigin = req.ip ?? '127.0.0.1';
    const userAgent = req.headers['user-agent'] ?? 'Client';

    return await this.generarUrl.ejecutar(
      id,
      usuario.id,
      usuario.roles,
      ipOrigin,
      userAgent,
    );
  }

  @Get(':id/assets/:assetId/download')
  @Roles('PACIENTE', 'REPRESENTANTE', 'MEDICO', 'VALIDADOR', 'LABORATORIO', 'IMAGENES')
  @HttpCode(HttpStatus.OK)
  async descargarAsset(
    @Param('id') id: string,
    @Param('assetId') assetId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
  ): Promise<DownloadAssetResponse> {
    const ipOrigin = req.ip ?? '127.0.0.1';
    const userAgent = req.headers['user-agent'] ?? 'Client';

    return await this.generarUrlAsset.ejecutar(
      id,
      assetId,
      usuario.id,
      usuario.roles,
      ipOrigin,
      userAgent,
    );
  }
}
