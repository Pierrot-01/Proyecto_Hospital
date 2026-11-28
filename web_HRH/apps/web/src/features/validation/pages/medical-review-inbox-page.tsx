import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DiagnosticResultItem, DiagnosticServiceType } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  EyeIcon,
  RefreshIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { useToast } from '../../../shared/ui/toast-context';
import { validationApi } from '../api/validation.api';
import { RadiologySplitView } from '../components/radiology-split-view';
import { RejectObservationDialog } from '../components/reject-observation-dialog';
import { SignValidationDialog } from '../components/sign-validation-dialog';

type ServiceTab = 'ALL' | DiagnosticServiceType;

export function MedicalReviewInboxPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { mostrar } = useToast();

  const [serviceTab, setServiceTab] = useState<ServiceTab>('ALL');
  const [selectedStudy, setSelectedStudy] = useState<DiagnosticResultItem | null>(null);
  const [signOpen, setSignOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingQuery = useQuery({
    queryKey: ['validation', 'pending', serviceTab],
    queryFn: ({ signal }) =>
      validationApi.listPending(serviceTab === 'ALL' ? undefined : serviceTab, signal),
  });

  const previewQuery = useQuery({
    queryKey: ['validation', 'preview', selectedStudy?.id, selectedStudy?.version],
    enabled: selectedStudy !== null,
    queryFn: ({ signal }) => validationApi.preview(selectedStudy!.id, signal),
    staleTime: 60_000,
  });

  const validateMutation = useMutation({
    mutationFn: (payload: {
      resultId: string;
      action: 'APPROVE' | 'REJECT';
      expectedVersion: number;
      rejectionReason?: string;
    }) =>
      validationApi.validate(payload.resultId, {
        action: payload.action,
        expectedVersion: payload.expectedVersion,
        ...(payload.rejectionReason ? { rejectionReason: payload.rejectionReason } : {}),
      }),
    onSuccess: async (updated, variables) => {
      setActionError(null);
      setSignOpen(false);
      setRejectOpen(false);
      setSelectedStudy(null);
      mostrar(
        variables.action === 'APPROVE'
          ? 'Resultado aprobado y publicado'
          : 'Estudio devuelto para corrección',
        {
          description:
            variables.action === 'APPROVE'
              ? `${updated.examName} firmado digitalmente (v${updated.version}).`
              : `${updated.examName} devuelto al servicio de ${updated.serviceType.toLowerCase()}.`,
          tone: 'success',
        },
      );
      await queryClient.invalidateQueries({ queryKey: ['validation', 'pending'] });
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.status === 409) {
        setActionError(
          'Conflicto de versión (409): el estudio fue modificado o validado mientras se revisaba. Actualice la bandeja y revise la nueva versión antes de decidir.',
        );
        return;
      }
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo registrar la decisión médica.';
      setActionError(message);
    },
  });

  const activeVersion = previewQuery.data?.version ?? selectedStudy?.version ?? 1;

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Validación Facultativa</span>
          <h1>Bandeja de Revisión y Validación Médica</h1>
          <p className="page-header__desc">
            Revise el informe PDF y las placas adjuntas antes de aprobar con firma digital o
            devolver para corrección técnica.
          </p>
        </div>
        <div className="page-header__actions">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void pendingQuery.refetch()}
          >
            <RefreshIcon size={15} />
            <span>Actualizar bandeja</span>
          </Button>
        </div>
      </header>

      <div className="tab-bar" role="tablist" aria-label="Filtrar bandeja por servicio">
        {(
          [
            { id: 'ALL', label: 'Todos los servicios' },
            { id: 'LABORATORIO', label: 'Laboratorio' },
            { id: 'IMAGENES', label: 'Imágenes Diagnósticas' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={serviceTab === tab.id}
            onClick={() => {
              setServiceTab(tab.id);
              setSelectedStudy(null);
              setActionError(null);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {pendingQuery.isPending ? (
        <Skeleton height="6rem" label="Cargando estudios pendientes de validación" />
      ) : pendingQuery.isError ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>
            {pendingQuery.error instanceof ApiError
              ? pendingQuery.error.message
              : 'No se pudo cargar la bandeja de validación médica.'}
          </div>
        </div>
      ) : pendingQuery.data.length === 0 ? (
        <EmptyState
          illustration="documents"
          title="No hay estudios pendientes"
          description="Todos los resultados en esta vista han sido revisados."
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Servicio / Examen</th>
                <th>Versión</th>
                <th>Observación previa</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {pendingQuery.data.map((study) => {
                const isSelected = selectedStudy?.id === study.id;
                return (
                  <tr key={study.id} className={isSelected ? 'is-selected' : undefined}>
                    <td>
                      <strong>{study.patientName ?? 'Paciente registrado'}</strong>
                      <div className="xs muted mono">
                        {study.patientDocument ?? study.patientId}
                      </div>
                    </td>
                    <td>
                      <strong>{study.examName}</strong>
                      <div className="xs muted">
                        {study.serviceType} · {study.areaOrModality} ·{' '}
                        <span className="mono">{study.examCode}</span>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge--info mono">v{study.version}</span>
                    </td>
                    <td>
                      {study.rejectionReason ? (
                        <span className="small">{study.rejectionReason}</span>
                      ) : (
                        <span className="muted small">—</span>
                      )}
                    </td>
                    <td>
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'primary' : 'secondary'}
                        onClick={() => {
                          setSelectedStudy(study);
                          setActionError(null);
                        }}
                      >
                        <EyeIcon size={14} />
                        <span>{isSelected ? 'En revisión' : 'Revisar estudio'}</span>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedStudy ? (
        <section className="stack" aria-labelledby="review-detail-heading">
          <div className="card review-bar">
            <div className="stack stack--tight">
              <div className="row" style={{ gap: 'var(--space-2)' }}>
                <h2 id="review-detail-heading" style={{ margin: 0 }}>
                  Revisión previa a firma: {selectedStudy.examName}
                </h2>
                <span className="badge badge--info mono">v{activeVersion}</span>
              </div>
              <div className="metadata-strip">
                <span>
                  Paciente: <strong>{selectedStudy.patientName ?? selectedStudy.patientId}</strong>
                </span>
                <span>
                  DNI: <span className="mono">{selectedStudy.patientDocument ?? '—'}</span>
                </span>
                <span>
                  {selectedStudy.serviceType} · {selectedStudy.areaOrModality}
                </span>
              </div>
            </div>
            <div className="row" style={{ gap: 'var(--space-2)' }}>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setActionError(null);
                  setRejectOpen(true);
                }}
              >
                Devolver para corrección
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setActionError(null);
                  setSignOpen(true);
                }}
              >
                <ShieldCheckIcon size={16} />
                <span>Aprobar y firmar</span>
              </Button>
            </div>
          </div>

          {selectedStudy.rejectionReason ? (
            <div className="alert alert--warning">
              <AlertTriangleIcon size={18} />
              <div>
                <strong>Observación previa registrada:</strong> {selectedStudy.rejectionReason}
              </div>
            </div>
          ) : null}

          {previewQuery.isPending ? (
            <Skeleton height="12rem" label="Generando previsualización temporal del estudio" />
          ) : previewQuery.isError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>
                {previewQuery.error instanceof ApiError
                  ? previewQuery.error.message
                  : 'No se pudo cargar la previsualización del estudio.'}
              </div>
            </div>
          ) : (
            <RadiologySplitView
              preview={previewQuery.data}
              onRefreshPreview={() => void previewQuery.refetch()}
              refreshing={previewQuery.isFetching}
            />
          )}
        </section>
      ) : null}

      <SignValidationDialog
        study={selectedStudy ? { ...selectedStudy, version: activeVersion } : null}
        open={signOpen}
        onOpenChange={setSignOpen}
        loading={validateMutation.isPending}
        error={actionError}
        onConfirm={() => {
          if (!selectedStudy) return;
          validateMutation.mutate({
            resultId: selectedStudy.id,
            action: 'APPROVE',
            expectedVersion: activeVersion,
          });
        }}
      />

      <RejectObservationDialog
        study={selectedStudy ? { ...selectedStudy, version: activeVersion } : null}
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        loading={validateMutation.isPending}
        error={actionError}
        onConfirm={(reason) => {
          if (!selectedStudy) return;
          validateMutation.mutate({
            resultId: selectedStudy.id,
            action: 'REJECT',
            expectedVersion: activeVersion,
            rejectionReason: reason,
          });
        }}
      />
    </div>
  );
}
