import { useState } from 'react';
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

const AREAS_LABORATORIO = [
  'Hematología',
  'Bioquímica',
  'Microbiología',
  'Inmunología',
  'Uroanálisis',
  'Parasitología',
];

const MAX_PDF_BYTES = 10 * 1024 * 1024;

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

export function LabUploadPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { mostrar } = useToast();

  const [patientDocument, setPatientDocument] = useState('');
  const [area, setArea] = useState(AREAS_LABORATORIO[0] ?? 'Hematología');
  const [examCode, setExamCode] = useState('');
  const [examName, setExamName] = useState('');
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastUploaded, setLastUploaded] = useState<{
    id: string;
    hashSha256: string;
    version: number;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<DiagnosticStatus | ''>('');
  const [searchDoc, setSearchDoc] = useState('');

  const [rectifyTarget, setRectifyTarget] = useState<DiagnosticResultItem | null>(null);
  const [rectifyFiles, setRectifyFiles] = useState<File[]>([]);
  const [rectifyError, setRectifyError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['diagnostics', 'laboratory', statusFilter, searchDoc],
    queryFn: ({ signal }) =>
      diagnosticsApi.listLabResults(
        {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(searchDoc.trim() ? { patientDocument: searchDoc.trim() } : {}),
        },
        signal,
      ),
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      const pdf = pdfFiles[0];
      if (!pdf) throw new Error('Debe adjuntar el informe de laboratorio en formato PDF.');
      return diagnosticsApi.uploadLabResult(
        {
          patientDocument: patientDocument.trim(),
          area: area.trim(),
          examCode: examCode.trim(),
          examName: examName.trim(),
        },
        pdf,
      );
    },
    onSuccess: async (res) => {
      setFormError(null);
      setLastUploaded({ id: res.id, hashSha256: res.hashSha256, version: res.version });
      setPatientDocument('');
      setExamCode('');
      setExamName('');
      setPdfFiles([]);
      mostrar('Resultado cargado en bandeja médica', {
        description: `Versión v${res.version} registrada en estado PENDIENTE_VALIDACION.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['diagnostics', 'laboratory'] });
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo cargar el resultado de laboratorio.';
      setFormError(message);
    },
  });

  const rectifyMutation = useMutation({
    mutationFn: () => {
      if (!rectifyTarget) throw new Error('No hay resultado seleccionado.');
      const pdf = rectifyFiles[0];
      if (!pdf) throw new Error('Debe adjuntar el nuevo informe PDF corregido.');
      return diagnosticsApi.rectifyLabResult(rectifyTarget.id, rectifyTarget.version, pdf);
    },
    onSuccess: async (res) => {
      setRectifyError(null);
      setRectifyTarget(null);
      setRectifyFiles([]);
      mostrar('Informe corregido y reenviado', {
        description: `Actualizado a versión v${res.version} para nueva revisión médica.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['diagnostics', 'laboratory'] });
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
            : 'No se pudo reenviar el informe corregido.';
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
    if (examCode.trim().length < 2 || examName.trim().length < 3) {
      setFormError('Complete el código y nombre del examen de laboratorio.');
      return;
    }
    if (pdfFiles.length === 0) {
      setFormError('Debe seleccionar el informe en formato PDF (máx. 10 MB).');
      return;
    }
    uploadMutation.mutate();
  };

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Servicio de Laboratorio Clínico</span>
          <h1>Carga de Resultados de Laboratorio</h1>
          <p className="page-header__desc">
            Registre informes analíticos en PDF (máx. 10 MB) para revisión médica facultativa y
            gestione observaciones devueltas.
          </p>
        </div>
      </header>

      <section className="card stack" aria-labelledby="lab-upload-heading">
        <div className="card__header">
          <div>
            <h2 id="lab-upload-heading" style={{ margin: 0 }}>
              Nuevo informe de laboratorio
            </h2>
            <p className="card__header-sub">
              Complete los datos del paciente y adjunte el informe en formato PDF para enviarlo a
              revisión médica.
            </p>
          </div>
          <span className="badge badge--info">PDF máx. 10 MB</span>
        </div>

        <form onSubmit={handleSubmit} className="stack" noValidate>
          <div className="form-grid">
            <Field
              id="lab-patient-doc"
              label="Documento del paciente (DNI)"
              required
              hint="Debe corresponder a un paciente registrado."
            >
              <Input
                id="lab-patient-doc"
                value={patientDocument}
                onChange={(e) => setPatientDocument(e.target.value)}
                placeholder="Ej. 45678912"
                maxLength={12}
                disabled={uploadMutation.isPending}
              />
            </Field>

            <Field id="lab-area" label="Área de laboratorio" required>
              <select
                id="lab-area"
                className="select"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                disabled={uploadMutation.isPending}
              >
                {AREAS_LABORATORIO.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="lab-exam-code" label="Código de examen" required>
              <Input
                id="lab-exam-code"
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                placeholder="Ej. HEM-001"
                maxLength={50}
                disabled={uploadMutation.isPending}
              />
            </Field>

            <Field id="lab-exam-name" label="Nombre del examen" required>
              <Input
                id="lab-exam-name"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="Ej. Hemograma completo"
                maxLength={150}
                disabled={uploadMutation.isPending}
              />
            </Field>
          </div>

          <AccessibleDropzone
            id="lab-pdf-file"
            label="Informe analítico (PDF)"
            hint="Solo formato PDF (cabecera %PDF), tamaño máximo 10 MB. No se publica hasta validación médica."
            accept="application/pdf,.pdf"
            allowedMimeTypes={['application/pdf']}
            maxFileSizeBytes={MAX_PDF_BYTES}
            maxFiles={1}
            files={pdfFiles}
            onFilesChange={setPdfFiles}
            disabled={uploadMutation.isPending}
            progressPercent={uploadMutation.isPending ? 65 : null}
            required
          />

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
                <strong>Carga registrada:</strong> versión v{lastUploaded.version} · SHA-256:{' '}
                <span className="mono">{lastUploaded.hashSha256.slice(0, 16)}…</span>
              </div>
            </div>
          ) : null}

          <div className="row row--end">
            <Button type="submit" variant="primary" loading={uploadMutation.isPending}>
              <UploadIcon size={16} />
              <span>Cargar resultado de laboratorio</span>
            </Button>
          </div>
        </form>
      </section>

      <section className="card stack" aria-labelledby="lab-list-heading">
        <div className="row row--between">
          <h2 id="lab-list-heading" style={{ margin: 0 }}>
            Resultados registrados y observaciones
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
          <Field id="lab-filter-status" label="Filtrar por estado">
            <select
              id="lab-filter-status"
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

          <Field id="lab-filter-doc" label="Buscar por DNI">
            <Input
              id="lab-filter-doc"
              value={searchDoc}
              onChange={(e) => setSearchDoc(e.target.value)}
              placeholder="DNI del paciente"
              maxLength={12}
            />
          </Field>
        </div>

        {listQuery.isPending ? (
          <Skeleton height="5rem" label="Cargando resultados de laboratorio" />
        ) : listQuery.isError ? (
          <div role="alert" className="alert alert--error">
            <AlertCircleIcon size={18} />
            <div>
              {listQuery.error instanceof ApiError
                ? listQuery.error.message
                : 'No se pudo cargar la lista de resultados de laboratorio.'}
            </div>
          </div>
        ) : listQuery.data.length === 0 ? (
          <EmptyState
            illustration="documents"
            title="Sin resultados en esta vista"
            description="No se encontraron resultados de laboratorio con los filtros actuales."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>Examen</th>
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
                          {item.areaOrModality} · <span className="mono">{item.examCode}</span>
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
                          <span
                            className="badge"
                            aria-label="Resultado publicado bloqueado"
                          >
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
                              setRectifyFiles([]);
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
            setRectifyFiles([]);
            setRectifyError(null);
          }
        }}
        title="Corregir y reenviar informe de laboratorio"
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
          id="lab-rectify-pdf"
          label="Nuevo archivo PDF corregido"
          hint="Se enviará con control optimista de versión (expectedVersion)."
          accept="application/pdf,.pdf"
          allowedMimeTypes={['application/pdf']}
          maxFileSizeBytes={MAX_PDF_BYTES}
          maxFiles={1}
          files={rectifyFiles}
          onFilesChange={setRectifyFiles}
          disabled={rectifyMutation.isPending}
          required
        />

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
            disabled={rectifyFiles.length === 0}
            onClick={() => rectifyMutation.mutate()}
          >
            Reenviar informe corregido
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
