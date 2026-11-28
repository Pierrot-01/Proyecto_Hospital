import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../shared/database/database.module';
import { RedisModule } from '../../shared/redis/redis.module';
import { MinioModule } from '../../shared/storage/minio.module';
import { IdentityModule } from '../identity/identity.module';
import { AUDITORIA_SERVICE } from '../identity/application/ports/tokens';
import { AppointmentsModule } from '../appointments/appointments.module';
import { LaboratoryController } from './presentation/controllers/laboratory.controller';
import { ImagingController } from './presentation/controllers/imaging.controller';
import { ValidationController } from './presentation/controllers/validation.controller';
import { DeliveryController } from './presentation/controllers/delivery.controller';
import { CargarResultadoLaboratorioUseCase } from './application/use-cases/cargar-resultado-laboratorio.usecase';
import { CargarEstudioImagenesUseCase } from './application/use-cases/cargar-estudio-imagenes.usecase';
import { ListarResultadosServicioUseCase } from './application/use-cases/listar-resultados-servicio.usecase';
import { RectificarResultadoDiagnosticoUseCase } from './application/use-cases/rectificar-resultado.usecase';
import { ListarBandejaValidacionUseCase } from './application/use-cases/listar-bandeja-validacion.usecase';
import { PrevisualizarResultadoValidacionUseCase } from './application/use-cases/previsualizar-resultado-validacion.usecase';
import { AprobarResultadoUseCase } from './application/use-cases/aprobar-resultado.usecase';
import { RechazarResultadoUseCase } from './application/use-cases/rechazar-resultado.usecase';
import { ListarResultadosPacienteUseCase } from './application/use-cases/listar-resultados-paciente.usecase';
import { GenerarUrlDescargaUseCase } from './application/use-cases/generar-url-descarga.usecase';
import { GenerarEnlaceDescargaAssetUseCase } from './application/use-cases/generar-enlace-descarga-asset.usecase';
import { ProcesarLimpiezaBorradoresUseCase } from './application/use-cases/procesar-limpieza-borradores.usecase';
import { DiagnosticarObjetosHistoricosMinioUseCase } from './application/use-cases/diagnosticar-objetos-historicos.usecase';
import { DIAGNOSTICS_UNIT_OF_WORK } from './application/ports/diagnostics-unit-of-work.port';
import { STORAGE_CLEANUP_REPOSITORY } from './application/ports/storage-cleanup.repository';
import { DiagnosticsDrizzleRepository } from './infrastructure/persistence/diagnostics.drizzle-repository';
import { DiagnosticsDrizzleUnitOfWork } from './infrastructure/persistence/diagnostics-unit-of-work';
import { StorageCleanupDrizzleRepository } from './infrastructure/persistence/storage-cleanup.drizzle-repository';
import { MinioStorageAdapter } from './infrastructure/storage/minio-storage.adapter';
import { HorarioDrizzleRepository } from '../appointments/infrastructure/persistence/horario.drizzle-repository';

@Module({
  imports: [DatabaseModule, RedisModule, MinioModule, IdentityModule, AppointmentsModule],
  controllers: [
    LaboratoryController,
    ImagingController,
    ValidationController,
    DeliveryController,
  ],
  providers: [
    { provide: 'DiagnosticsRepository', useClass: DiagnosticsDrizzleRepository },
    { provide: DIAGNOSTICS_UNIT_OF_WORK, useClass: DiagnosticsDrizzleUnitOfWork },
    { provide: STORAGE_CLEANUP_REPOSITORY, useClass: StorageCleanupDrizzleRepository },
    { provide: 'StoragePort', useClass: MinioStorageAdapter },
    { provide: 'DisponibilidadRepository', useClass: HorarioDrizzleRepository },
    { provide: 'AuditoriaServicePort', useExisting: AUDITORIA_SERVICE },

    CargarResultadoLaboratorioUseCase,
    CargarEstudioImagenesUseCase,
    ListarResultadosServicioUseCase,
    RectificarResultadoDiagnosticoUseCase,
    ListarBandejaValidacionUseCase,
    PrevisualizarResultadoValidacionUseCase,
    AprobarResultadoUseCase,
    RechazarResultadoUseCase,
    ListarResultadosPacienteUseCase,
    GenerarUrlDescargaUseCase,
    GenerarEnlaceDescargaAssetUseCase,
    ProcesarLimpiezaBorradoresUseCase,
    DiagnosticarObjetosHistoricosMinioUseCase,
  ],
  exports: [
    CargarResultadoLaboratorioUseCase,
    CargarEstudioImagenesUseCase,
    ListarResultadosServicioUseCase,
    RectificarResultadoDiagnosticoUseCase,
    ListarBandejaValidacionUseCase,
    PrevisualizarResultadoValidacionUseCase,
    AprobarResultadoUseCase,
    RechazarResultadoUseCase,
    ListarResultadosPacienteUseCase,
    GenerarUrlDescargaUseCase,
    GenerarEnlaceDescargaAssetUseCase,
    ProcesarLimpiezaBorradoresUseCase,
    DiagnosticarObjetosHistoricosMinioUseCase,
  ],
})
export class DiagnosticsModule {}
