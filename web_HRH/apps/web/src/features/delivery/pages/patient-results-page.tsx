import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type {
  DiagnosticAssetDto,
  DiagnosticResultItem,
  DiagnosticServiceType,
} from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  EyeIcon,
  FlaskIcon,
  ImageIcon,
  RefreshIcon,
} from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { deliveryApi } from '../api/delivery.api';
import { DependentSwitcher } from '../components/dependent-switcher';
import { DiagnosticCanvasViewer } from '../components/diagnostic-canvas-viewer';
import { DownloadButton } from '../components/download-button';
import { Link } from 'react-router-dom';
import { useSession } from '../../auth/hooks/use-session';

interface ActiveAssetViewer {
  resultId: string;
  examName: string;
  asset: DiagnosticAssetDto;
  downloadUrl: string;
  expiresInSeconds: number;
}

interface ActiveReportViewer {
  resultId: string;
  examName: string;
  fileName: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

/**
 * Spec 008: una cuenta web sin verificar (N1) no puede ver resultados; se le explica cómo
 * verificar su identidad en lugar de llamar a un servicio que el servidor rechazaría.
 */
export function PatientResultsPage(): React.JSX.Element {
  const { data: sesion } = useSession();
  if (sesion?.accessLevel === 'N1') {
    return (
      <div className="stack stack--lg">
        <header className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <span className="page-header__eyebrow">Historial diagnóstico</span>
            <h1>Mis resultados</h1>
          </div>
        </header>
        <section className="card stack" aria-labelledby="verificar-titulo">
          <h2 id="verificar-titulo" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
            Verifique su identidad para ver sus resultados
          </h2>
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            Su cuenta se creó en línea y por ahora permite reservar citas. Para proteger su información
            clínica, los resultados se habilitan cuando Admisión confirma que la cuenta es suya: envíe una
            foto de su DNI y una selfie, o acérquese a ventanilla con su DNI.
          </p>
          <div className="row">
            <Link to="/app/verification" className="btn btn--primary">
              Verificar mi identidad
            </Link>
          </div>
        </section>
      </div>
    );
  }
  return <PatientResultsContent />;
}

function PatientResultsContent(): React.JSX.Element {
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [serviceTab, setServiceTab] = useState<DiagnosticServiceType>('LABORATORIO');
  const [assetViewer, setAssetViewer] = useState<ActiveAssetViewer | null>(null);
  const [reportViewer, setReportViewer] = useState<ActiveReportViewer | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [loadingViewer, setLoadingViewer] = useState(false);

  const contextsQuery = useQuery({
    queryKey: ['delivery', 'contexts'],
    queryFn: ({ signal }) => deliveryApi.listContexts(signal),
  });

  useEffect(() => {
    const contexts = contextsQuery.data?.contexts ?? [];
    if (contexts.length === 0) {
      setSelectedPatientId('');
      return;
    }
    const stillValid = contexts.some((c) => c.patientId === selectedPatientId);
    if (!stillValid) {
      setSelectedPatientId(contexts[0]!.patientId);
    }
  }, [contextsQuery.data, selectedPatientId]);

  const resultsQuery = useQuery({
    queryKey: ['delivery', 'results', selectedPatientId, serviceTab],
    enabled: selectedPatientId !== '',
    queryFn: ({ signal }) =>
      deliveryApi.listPatientResults(selectedPatientId, serviceTab, signal),
  });

  const openReportPreview = async (item: DiagnosticResultItem): Promise<void> => {
    setViewerError(null);
    setLoadingViewer(true);
    try {
      const res = await deliveryApi.getReportDownloadUrl(item.id);
      setReportViewer({
        resultId: item.id,
        examName: item.examName,
        fileName: res.fileName,
        downloadUrl: res.downloadUrl,
        expiresInSeconds: res.expiresInSeconds,
      });
    } catch (err: unknown) {
      setViewerError(
        err instanceof ApiError
          ? err.message
          : 'No se pudo abrir el informe en este momento.',
      );
    } finally {
      setLoadingViewer(false);
    }
  };

  const openAssetViewer = async (
    item: DiagnosticResultItem,
    asset: DiagnosticAssetDto,
  ): Promise<void> => {
    setViewerError(null);
    setLoadingViewer(true);
    try {
      const res = await deliveryApi.getAssetDownloadUrl(item.id, asset.id);
      setAssetViewer({
        resultId: item.id,
        examName: item.examName,
        asset,
        downloadUrl: res.downloadUrl,
        expiresInSeconds: res.expiresInSeconds,
      });
    } catch (err: unknown) {
      setViewerError(
        err instanceof ApiError
          ? err.message
          : 'No se pudo abrir la imagen diagnóstica en este momento.',
      );
    } finally {
      setLoadingViewer(false);
    }
  };

  const renewAssetUrl = async (): Promise<void> => {
    if (!assetViewer) return;
    setLoadingViewer(true);
    try {
      const res = await deliveryApi.getAssetDownloadUrl(
        assetViewer.resultId,
        assetViewer.asset.id,
      );
      setAssetViewer({
        ...assetViewer,
        downloadUrl: res.downloadUrl,
        expiresInSeconds: res.expiresInSeconds,
      });
    } catch (err: unknown) {
      setViewerError(
        err instanceof ApiError
          ? err.message
          : 'No se pudo renovar el acceso a la imagen.',
      );
    } finally {
      setLoadingViewer(false);
    }
  };

  const contexts = contextsQuery.data?.contexts ?? [];

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Historial diagnóstico</span>
          <h1>Mis Resultados de Diagnóstico</h1>
          <p className="page-header__desc">
            Consulte, visualice y descargue sus informes de laboratorio e imágenes médicas
            validados por el especialista.
          </p>
        </div>
        {selectedPatientId ? (
          <div className="page-header__actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                void contextsQuery.refetch();
                void resultsQuery.refetch();
              }}
            >
              <RefreshIcon size={15} />
              <span>Actualizar</span>
            </Button>
          </div>
        ) : null}
      </header>

      {contextsQuery.isPending ? (
        <Skeleton height="4.5rem" label="Verificando expedientes autorizados" />
      ) : contextsQuery.isError ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>
            {contextsQuery.error instanceof ApiError
              ? contextsQuery.error.message
              : 'No se pudieron cargar los expedientes autorizados.'}
          </div>
        </div>
      ) : contexts.length === 0 ? (
        <EmptyState
          illustration="documents"
          title="Sin expedientes clínicos vinculados"
          description="Su cuenta no registra un expediente de paciente ni representaciones vigentes con alcance RESULTADOS."
        />
      ) : (
        <>
          <DependentSwitcher
            contexts={contexts}
            selectedPatientId={selectedPatientId}
            onSelect={(pid) => {
              setSelectedPatientId(pid);
              setViewerError(null);
            }}
          />

          <div className="tab-bar" role="tablist" aria-label="Tipo de resultado diagnóstico">
            <button
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={serviceTab === 'LABORATORIO'}
              onClick={() => setServiceTab('LABORATORIO')}
            >
              <FlaskIcon size={16} />
              <span>Laboratorio Clínico</span>
            </button>
            <button
              type="button"
              role="tab"
              className="tab-btn"
              aria-selected={serviceTab === 'IMAGENES'}
              onClick={() => setServiceTab('IMAGENES')}
            >
              <ImageIcon size={16} />
              <span>Imágenes Diagnósticas</span>
            </button>
          </div>

          {viewerError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>{viewerError}</div>
            </div>
          ) : null}

          {resultsQuery.isPending ? (
            <div className="card stack">
              <Skeleton height="5rem" label="Cargando resultados diagnósticos" />
              <Skeleton height="5rem" label="Cargando resultados diagnósticos" />
            </div>
          ) : resultsQuery.isError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>
                {resultsQuery.error instanceof ApiError && resultsQuery.error.status === 403
                  ? 'Acceso denegado: la representación pudo haber sido revocada o vencida.'
                  : resultsQuery.error instanceof ApiError
                    ? resultsQuery.error.message
                    : 'No se pudieron cargar los resultados.'}
              </div>
            </div>
          ) : resultsQuery.data.length === 0 ? (
            <EmptyState
              illustration="documents"
              title={`Sin resultados de ${serviceTab === 'LABORATORIO' ? 'laboratorio' : 'imágenes'}`}
              description="Cuando sus estudios sean cargados y validados por un médico, aparecerán disponibles aquí."
            />
          ) : (
            <div className="stack">
              {resultsQuery.data.map((item) => {
                const disponible = item.canDownload && item.status === 'VALIDADO';
                return (
                  <article
                    key={item.id}
                    className={`card stack stack--tight result-card${disponible ? ' result-card--validated' : ''}`}
                  >
                    <div className="row row--between" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>{item.examName}</h2>
                        <div className="metadata-strip" style={{ marginTop: 4 }}>
                          <span>{item.areaOrModality}</span>
                          <span>
                            Código <span className="mono">{item.examCode}</span>
                          </span>
                          <span className="tabular-nums">
                            Registrado el {new Date(item.createdAt).toLocaleDateString('es-PE')}
                          </span>
                        </div>
                      </div>
                      <span className={disponible ? 'badge badge--success' : 'badge badge--warning'}>
                        {disponible ? <CheckCircleIcon size={13} /> : <ClockIcon size={13} />}
                        <span>{item.displayStatus}</span>
                      </span>
                    </div>

                    {disponible ? (
                      <>
                        {item.doctorName ? (
                          <p className="small muted" style={{ margin: 0 }}>
                            Validado por: <strong>{item.doctorName}</strong>
                            {item.doctorCmp ? ` (${item.doctorCmp})` : ''}
                            {item.validatedAt
                              ? ` · ${new Date(item.validatedAt).toLocaleString('es-PE')}`
                              : ''}
                          </p>
                        ) : null}

                        <div className="row" style={{ alignItems: 'flex-start', paddingTop: 'var(--space-1)' }}>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={loadingViewer}
                            onClick={() => void openReportPreview(item)}
                          >
                            <EyeIcon size={15} />
                            <span>Ver informe PDF</span>
                          </Button>
                          <DownloadButton
                            label="Descargar PDF"
                            requestDownload={(signal) =>
                              deliveryApi.getReportDownloadUrl(item.id, signal)
                            }
                          />
                        </div>

                        {item.assets && item.assets.length > 0 ? (
                          <div className="stack stack--tight" style={{ marginTop: 'var(--space-2)' }}>
                            <p className="small" style={{ margin: 0, fontWeight: 600 }}>
                              Imágenes clave ({item.assets.length})
                            </p>
                            <div className="stack stack--tight">
                              {item.assets.map((asset) => (
                                <div key={asset.id} className="asset-chip">
                                  <span className="small">
                                    Placa {asset.assetOrder}: <strong>{asset.fileName}</strong>
                                  </span>
                                  <div className="row" style={{ gap: 'var(--space-2)' }}>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="secondary"
                                      loading={loadingViewer}
                                      onClick={() => void openAssetViewer(item, asset)}
                                    >
                                      <EyeIcon size={15} />
                                      <span>Ver en visor</span>
                                    </Button>
                                    <DownloadButton
                                      label="Descargar"
                                      variant="ghost"
                                      requestDownload={(signal) =>
                                        deliveryApi.getAssetDownloadUrl(item.id, asset.id, signal)
                                      }
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <p className="small muted" style={{ margin: 0 }}>
                        Su estudio está siendo revisado por el personal médico. Estará disponible
                        para visualización y descarga una vez validado.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog
        open={reportViewer !== null}
        onOpenChange={(open) => {
          if (!open) setReportViewer(null);
        }}
        title={reportViewer ? `Informe: ${reportViewer.examName}` : 'Informe diagnóstico'}
        description={reportViewer ? reportViewer.fileName : undefined}
      >
        {reportViewer ? (
          <div className="stack">
            <iframe
              title={`Visor PDF ${reportViewer.fileName}`}
              src={reportViewer.downloadUrl}
              style={{
                width: '100%',
                minHeight: 420,
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
              }}
            />
            <div className="row row--end">
              <a
                href={reportViewer.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--secondary btn--sm"
              >
                <ExternalLinkIcon size={15} />
                <span>Abrir en nueva pestaña</span>
              </a>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={assetViewer !== null}
        onOpenChange={(open) => {
          if (!open) setAssetViewer(null);
        }}
        title={
          assetViewer
            ? `Visor radiológico: ${assetViewer.examName} (Placa ${assetViewer.asset.assetOrder})`
            : 'Visor radiológico'
        }
      >
        {assetViewer ? (
          <DiagnosticCanvasViewer
            imageUrl={assetViewer.downloadUrl}
            fileName={assetViewer.asset.fileName}
            expiresInSeconds={assetViewer.expiresInSeconds}
            onRenewUrl={() => void renewAssetUrl()}
            renewing={loadingViewer}
          />
        ) : null}
      </Dialog>
    </div>
  );
}
