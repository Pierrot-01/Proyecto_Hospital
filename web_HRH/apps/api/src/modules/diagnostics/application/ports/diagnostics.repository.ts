import type { ResultadoDiagnostico, TipoServicioDiagnostico } from '../../domain/entities/resultado-diagnostico';
import type { EstudioAsset } from '../../domain/entities/estudio-asset';

export interface DiagnosticsRepository {
  save(resultado: ResultadoDiagnostico, expectedPreviousVersion?: number): Promise<void>;
  findById(id: string): Promise<ResultadoDiagnostico | null>;
  findByPatientId(
    patientId: string,
    filter?: { serviceType?: TipoServicioDiagnostico | undefined; onlyValidated?: boolean | undefined },
  ): Promise<ResultadoDiagnostico[]>;
  findPendingValidation(serviceType?: TipoServicioDiagnostico): Promise<ResultadoDiagnostico[]>;
  findByServiceType(
    serviceType: TipoServicioDiagnostico,
    filter?: {
      status?: 'PENDIENTE_VALIDACION' | 'VALIDADO' | 'RECHAZADO' | undefined;
      patientId?: string | undefined;
    },
  ): Promise<ResultadoDiagnostico[]>;

  saveAssets(assets: EstudioAsset[]): Promise<void>;
  replaceAssets(resultId: string, assets: EstudioAsset[]): Promise<void>;
  findAssetsByResultId(resultId: string): Promise<EstudioAsset[]>;
}
