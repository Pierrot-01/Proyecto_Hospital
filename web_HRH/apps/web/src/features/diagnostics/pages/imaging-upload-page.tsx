import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DiagnosticResultItem, DiagnosticStatus } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  LockIcon,
  RefreshIcon,
  UploadIcon,
} from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { Skeleton } from '../../../shared/ui/skeleton';
import { useToast } from '../../../shared/ui/toast-context';
import { diagnosticsApi } from '../api/diagnostics.api';
import { AccessibleDropzone } from '../components/accessible-dropzone';

const MODALIDADES_IMAGENES = [
  'Rayos X',
  'Ecografía',
  'Tomografía',
  'Resonancia Magnética',
  'Mamografía',
];

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function estadoBadge(status: DiagnosticStatus): {
  clase: string;
  texto: string;
  icono: React.JSX.Element;
} {
  if (status === 'VALIDADO') {
    return {
      clase: 'badge badge--success',
      texto: 'Publicado y Validado',
      icono: <CheckCircleIcon size={13} />,
    };
  }
  if (status === 'RECHAZADO') {
    return {
      clase: 'badge badge--danger',
      texto: 'Devuelto para corrección',
      icono: <AlertTriangleIcon size={13} />,
    };
  }
  return {
    clase: 'badge badge--warning',
    texto: 'Pendiente de validación',
    icono: <ClockIcon size={13} />,
  };
}

export function ImagingUploadPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { mostrar } = useToast();

  const [patientDocument, setPatientDocument] = useState('');
  const [modality, setModality] = useState(MODALIDADES_IMAGENES[0] ?? 'Rayos X');
  const [studyCode, setStudyCode] = useState('');
  const [studyName, setStudyName] = useState('');
  const [reportFiles, setReportFiles] = useState<File[]>([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastUploaded, setLastUploaded] = useState<{
    id: string;
    hashSha256: string;
    version: number;
    assetsCount: number;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<DiagnosticStatus | ''>('');
  const [searchDoc, setSearchDoc] = useState('');

  const [rectifyTarget, setRectifyTarget] = useState<DiagnosticResultItem | null>(null);
  const [rectifyReportFiles, setRectifyReportFiles] = useState<File[]>([]);
  const [rectifyImageFiles, setRectifyImageFiles] = useState<File[]>([]);
  const [replaceImages, setReplaceImages] = useState(false);
  const [rectifyError, setRectifyError] = useState<string | null>(null);

  const previews = useMemo(
    () => imageFiles.map((file) => ({ name: file.name, url: URL.createObjectURL(file) })),
    [imageFiles],
  );

  useEffect(() => {
    return () => {
      for (const p of previews) {
        URL.revokeObjectURL(p.url);
      }
    };
  }, [previews]);

  const listQuery = useQuery({
    queryKey: ['diagnostics', 'imaging', statusFilter, searchDoc],
    queryFn: ({ signal }) =>
      diagnosticsApi.listImagingStudies(
        {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(searchDoc.trim() ? { patientDocument: searchDoc.trim() } : {}),
        },
        signal,
      ),
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      const report = reportFiles[0];
      if (!report) throw new Error('Debe adjuntar el informe radiológico en formato PDF.');
      return diagnosticsApi.uploadImagingStudy(
        {
          patientDocument: patientDocument.trim(),
          modality: modality.trim(),
          studyCode: studyCode.trim(),
          studyName: studyName.trim(),
        },
        report,
        imageFiles,
      );
    },
    onSuccess: async (res) => {
      setFormError(null);
      setLastUploaded({
        id: res.id,
        hashSha256: res.hashSha256,
        version: res.version,
        assetsCount: res.assetsCount,
      });
      setPatientDocument('');
      setStudyCode('');
      setStudyName('');
      setReportFiles([]);
      setImageFiles([]);
      mostrar('Estudio de imágenes cargado', {
        description: `Versión v${res.version} con ${res.assetsCount} imagen(es) clave enviada a validación.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['diagnostics', 'imaging'] });
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo cargar el estudio de imágenes.';
      setFormError(message);
    },
  });

  const rectifyMutation = useMutation({
    mutationFn: () => {
      if (!rectifyTarget) throw new Error('No hay estudio seleccionado.');
      const report = rectifyReportFiles[0];
      if (!report) throw new Error('Debe adjuntar el informe radiológico PDF corregido.');
      return diagnosticsApi.rectifyImagingStudy(rectifyTarget.id, rectifyTarget.version, report, {
        replaceImages,
        ...(replaceImages ? { images: rectifyImageFiles } : {}),
      });
    },
    onSuccess: async (res) => {
      setRectifyError(null);
      setRectifyTarget(null);
      setRectifyReportFiles([]);
      setRectifyImageFiles([]);
      setReplaceImages(false);
      mostrar('Estudio corregido y reenviado', {
        description: `Actualizado a versión v${res.version} para nueva revisión médica.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['diagnostics', 'imaging'] });
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError && err.status === 409) {
        setRectifyError(
          'Conflicto de versión o estado: el estudio fue modificado o validado concurrentemente. Actualice la bandeja antes de reintentar.',
        );
        return;
      }
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo reenviar el estudio corregido.';
      setRectifyError(message);
    },
  });

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFormError(null);
    if (patientDocument.trim().length < 8) {
      setFormError('Ingrese un número de documento de paciente válido (8 a 12 caracteres).');
      return;
    }
    if (studyCode.trim().length < 2 || studyName.trim().length < 3) {
      setFormError('Complete el código y nombre del estudio radiológico.');
      return;
    }
    if (reportFiles.length === 0) {
      setFormError('Debe adjuntar el informe radiológico en PDF (máx. 10 MB).');
      return;
    }
    uploadMutation.mutate();
  };

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Servicio de Diagnóstico por Imágenes</span>
          <h1>Carga de Estudios de Imágenes Diagnósticas</h1>
          <p className="page-header__desc">
            Cargue el informe radiológico en PDF (máx. 10 MB) y hasta 3 imágenes representativas
            JPEG/PNG (máx. 5 MB c/u).
          </p>
        </div>
      </header>

      <section className="card stack" aria-labelledby="img-upload-heading">
        <div className="card__header">
          <div>
            <h2 id="img-upload-heading" style={{ margin: 0 }}>
              Nuevo estudio de imágenes
            </h2>
            <p className="card__header-sub">
              Adjunte el informe radiológico en PDF y, opcionalmente, hasta 3 placas clave en JPEG
              o PNG.
            </p>
          </div>
          <span className="badge badge--info">PDF + hasta 3 placas</span>
        </div>

        <form onSubmit={handleSubmit} className="stack" noValidate>
          <div className="form-grid">
            <Field
              id="img-patient-doc"
              label="Documento del paciente (DNI)"
              required
              hint="Debe corresponder a un paciente registrado."
            >
              <Input
                id="img-patient-doc"
                value={patientDocument}
                onChange={(e) => setPatientDocument(e.target.value)}
                placeholder="Ej. 45678912"
                maxLength={12}
                disabled={uploadMutation.isPending}
              />
            </Field>

            <Field id="img-modality" label="Modalidad diagnóstica" required>
              <select
                id="img-modality"
                className="select"
                value={modality}
                onChange={(e) => setModality(e.target.value)}
                disabled={uploadMutation.isPending}
              >
                {MODALIDADES_IMAGENES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="img-study-code" label="Código de estudio" required>
              <Input
                id="img-study-code"
                value={studyCode}
                onChange={(e) => setStudyCode(e.target.value)}
                placeholder="Ej. RX-TOR-01"
                maxLength={50}
                disabled={uploadMutation.isPending}
              />
            </Field>

            <Field id="img-study-name" label="Nombre del estudio" required>
              <Input
                id="img-study-name"
                value={studyName}
                onChange={(e) => setStudyName(e.target.value)}
                placeholder="Ej. Radiografía de tórax PA"
                maxLength={150}
                disabled={uploadMutation.isPending}
              />
            </Field>
          </div>

          <div className="dropzone-grid">
            <AccessibleDropzone
              id="img-report-pdf"
              label="Informe radiológico (PDF)"
              hint="Obligatorio. Formato PDF, tamaño máximo 10 MB."
              accept="application/pdf,.pdf"
              allowedMimeTypes={['application/pdf']}
              maxFileSizeBytes={MAX_PDF_BYTES}
              maxFiles={1}
              files={reportFiles}
              onFilesChange={setReportFiles}
              disabled={uploadMutation.isPending}
              progressPercent={uploadMutation.isPending ? 65 : null}
              required
            />

            <AccessibleDropzone
              id="img-key-images"
              label="Imágenes representativas (JPEG / PNG)"
              hint="Opcional: hasta 3 placas en formato JPEG o PNG, máximo 5 MB cada una."
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              allowedMimeTypes={['image/jpeg', 'image/png']}
              maxFileSizeBytes={MAX_IMAGE_BYTES}
              maxFiles={3}
              files={imageFiles}
              onFilesChange={setImageFiles}
              disabled={uploadMutation.isPending}
            />
          </div>

          {previews.length > 0 ? (
            <div>
              <p className="field__label" style={{ marginBottom: 'var(--space-2)' }}>
                Vista previa de placas seleccionadas ({previews.length}/3)
              </p>
              <div className="preview-strip">
                {previews.map((p, idx) => (
                  <figure key={`${p.name}-${idx}`} className="preview-thumb">
                    <img src={p.url} alt={`Vista previa placa ${idx + 1}: ${p.name}`} />
                    <figcaption className="xs muted" style={{ wordBreak: 'break-word', marginTop: 4 }}>
                      {p.name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ) : null}

          {formError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>{formError}</div>
            </div>
          ) : null}

          {lastUploaded ? (
            <div role="status" className="alert alert--success">
              <CheckCircleIcon size={18} />
              <div>
                <strong>Estudio registrado:</strong> versión v{lastUploaded.version} ·{' '}
                {lastUploaded.assetsCount} placa(s) · SHA-256:{' '}
                <span className="mono">{lastUploaded.hashSha256.slice(0, 16)}…</span>
              </div>
            </div>
          ) : null}

          <div className="row row--end">
            <Button type="submit" variant="primary" loading={uploadMutation.isPending}>
              <UploadIcon size={16} />
              <span>Cargar estudio de imágenes</span>
            </Button>
          </div>
        </form>
      </section>

      <section className="card stack" aria-labelledby="img-list-heading">
        <div className="row row--between">
          <h2 id="img-list-heading" style={{ margin: 0 }}>
            Estudios registrados y observaciones
          </h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void listQuery.refetch()}
          >
            <RefreshIcon size={15} />
            <span>Actualizar bandeja</span>
          </Button>
        </div>

        <div className="filter-bar">
          <Field id="img-filter-status" label="Filtrar por estado">
            <select
              id="img-filter-status"
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DiagnosticStatus | '')}
            >
              <option value="">Todos</option>
              <option value="RECHAZADO">Devueltos para corrección</option>
              <option value="PENDIENTE_VALIDACION">Pendientes de validación</option>
              <option value="VALIDADO">Publicados y validados</option>
            </select>
          </Field>

          <Field id="img-filter-doc" label="Buscar por DNI">
            <Input
              id="img-filter-doc"
              value={searchDoc}
              onChange={(e) => setSearchDoc(e.target.value)}
              placeholder="DNI del paciente"
              maxLength={12}
            />
          </Field>
        </div>

        {listQuery.isPending ? (
          <Skeleton height="5rem" label="Cargando estudios de imágenes" />
        ) : listQuery.isError ? (
          <div role="alert" className="alert alert--error">
            <AlertCircleIcon size={18} />
            <div>
              {listQuery.error instanceof ApiError
                ? listQuery.error.message
                : 'No se pudo cargar la lista de estudios de imágenes.'}
            </div>
          </div>
        ) : listQuery.data.length === 0 ? (
          <EmptyState
            illustration="documents"
            title="Sin estudios en esta vista"
            description="No se encontraron estudios de imágenes con los filtros actuales."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>Estudio / Placas</th>
                  <th>Estado / Versión</th>
                  <th>Observación médica</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.data.map((item) => {
                  const badge = estadoBadge(item.status);
                  const esPublicado = item.status === 'VALIDADO';
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.patientName ?? 'Paciente registrado'}</strong>
                        <div className="xs muted mono">{item.patientDocument ?? item.patientId}</div>
                      </td>
                      <td>
                        <strong>{item.examName}</strong>
                        <div className="xs muted">
                          {item.areaOrModality} · <span className="mono">{item.examCode}</span> ·{' '}
                          {item.assets?.length ?? 0} placa(s)
                        </div>
                      </td>
                      <td>
                        <span className={badge.clase}>
                          {badge.icono}
                          <span>{badge.texto}</span>
                        </span>
                        <div className="xs muted" style={{ marginTop: 4 }}>
                          Versión v{item.version}
                        </div>
                      </td>
                      <td>
                        {item.rejectionReason ? (
                          <div className="alert alert--warning" style={{ padding: 'var(--space-2)' }}>
                            <AlertTriangleIcon size={15} />
                            <span>{item.rejectionReason}</span>
                          </div>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </td>
                      <td>
                        {esPublicado ? (
                          <span className="badge">
                            <LockIcon size={12} />
                            <span>Bloqueado (publicado)</span>
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant={item.status === 'RECHAZADO' ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => {
                              setRectifyTarget(item);
                              setRectifyReportFiles([]);
                              setRectifyImageFiles([]);
                              setReplaceImages(false);
                              setRectifyError(null);
                            }}
                          >
                            Corregir y reenviar
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Dialog
        open={rectifyTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRectifyTarget(null);
            setRectifyReportFiles([]);
            setRectifyImageFiles([]);
            setReplaceImages(false);
            setRectifyError(null);
          }
        }}
        title="Corregir y reenviar estudio de imágenes"
        description={
          rectifyTarget
            ? `${rectifyTarget.examName} (${rectifyTarget.examCode}) · Versión actual v${rectifyTarget.version}`
            : undefined
        }
      >
        {rectifyTarget?.rejectionReason ? (
          <div className="alert alert--warning">
            <AlertTriangleIcon size={18} />
            <div>
              <strong>Motivo de devolución previo:</strong> {rectifyTarget.rejectionReason}
            </div>
          </div>
        ) : null}

        <AccessibleDropzone
          id="img-rectify-pdf"
          label="Nuevo informe radiológico (PDF)"
          hint="Por defecto se conservan las imágenes clave válidas ya adjuntas."
          accept="application/pdf,.pdf"
          allowedMimeTypes={['application/pdf']}
          maxFileSizeBytes={MAX_PDF_BYTES}
          maxFiles={1}
          files={rectifyReportFiles}
          onFilesChange={setRectifyReportFiles}
          disabled={rectifyMutation.isPending}
          required
        />

        <label className="checkbox-card">
          <input
            type="checkbox"
            checked={replaceImages}
            onChange={(e) => {
              setReplaceImages(e.target.checked);
              if (!e.target.checked) setRectifyImageFiles([]);
            }}
            disabled={rectifyMutation.isPending}
          />
          <span>
            Reemplazar también las imágenes clave actuales ({rectifyTarget?.assets?.length ?? 0}{' '}
            adjunta(s))
          </span>
        </label>

        {replaceImages ? (
          <AccessibleDropzone
            id="img-rectify-images"
            label="Nuevas imágenes clave (JPEG / PNG)"
            hint="Hasta 3 placas nuevas (máx. 5 MB c/u)."
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            allowedMimeTypes={['image/jpeg', 'image/png']}
            maxFileSizeBytes={MAX_IMAGE_BYTES}
            maxFiles={3}
            files={rectifyImageFiles}
            onFilesChange={setRectifyImageFiles}
            disabled={rectifyMutation.isPending}
          />
        ) : null}

        {rectifyError ? (
          <div role="alert" className="alert alert--error">
            <AlertCircleIcon size={18} />
            <div>{rectifyError}</div>
          </div>
        ) : null}

        <div className="row row--end">
          <Button
            type="button"
            variant="primary"
            loading={rectifyMutation.isPending}
            disabled={rectifyReportFiles.length === 0}
            onClick={() => rectifyMutation.mutate()}
          >
            Reenviar estudio corregido
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
