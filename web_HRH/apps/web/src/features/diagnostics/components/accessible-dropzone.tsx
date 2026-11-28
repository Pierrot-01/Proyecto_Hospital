import { useId, useRef, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { CheckCircleIcon, FileTextIcon, UploadIcon } from '../../../shared/ui/icons';

export interface AccessibleDropzoneProps {
  id?: string;
  label: string;
  hint?: string;
  accept: string;
  allowedMimeTypes: string[];
  maxFileSizeBytes: number;
  maxFiles?: number;
  files: File[];
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
  progressPercent?: number | null;
  error?: string | null;
  required?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AccessibleDropzone({
  id,
  label,
  hint,
  accept,
  allowedMimeTypes,
  maxFileSizeBytes,
  maxFiles = 1,
  files,
  onFilesChange,
  disabled = false,
  progressPercent = null,
  error = null,
  required = false,
}: AccessibleDropzoneProps): React.JSX.Element {
  const autoId = useId();
  const inputId = id ?? autoId;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const validarYAgregar = (incoming: FileList | null): void => {
    if (!incoming || incoming.length === 0) return;
    setLocalError(null);

    const seleccionados = Array.from(incoming);
    const combinados = maxFiles === 1 ? seleccionados.slice(0, 1) : [...files, ...seleccionados];

    if (combinados.length > maxFiles) {
      setLocalError(`Se permite un máximo de ${maxFiles} archivo(s).`);
      return;
    }

    for (const file of combinados) {
      if (file.size > maxFileSizeBytes) {
        setLocalError(
          `El archivo "${file.name}" supera el límite permitido de ${formatBytes(maxFileSizeBytes)}.`,
        );
        return;
      }
      if (allowedMimeTypes.length > 0 && file.type && !allowedMimeTypes.includes(file.type)) {
        setLocalError(
          `Formato no permitido para "${file.name}". Tipos aceptados: ${allowedMimeTypes.join(', ')}.`,
        );
        return;
      }
    }

    onFilesChange(combinados);
  };

  const abrirSelector = (): void => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const eliminarArchivo = (index: number): void => {
    const siguientes = files.filter((_, i) => i !== index);
    setLocalError(null);
    onFilesChange(siguientes);
  };

  const mensajeError = error ?? localError;

  return (
    <div className="field">
      <label htmlFor={inputId} className="field__label">
        {label}
        {required ? (
          <span className="field__required" aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </label>

      {hint ? (
        <p id={`${inputId}-hint`} className="field__hint">
          {hint}
        </p>
      ) : null}

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={maxFiles > 1}
        disabled={disabled}
        className="sr-only"
        aria-describedby={
          [hint ? `${inputId}-hint` : '', mensajeError ? `${inputId}-error` : '']
            .filter(Boolean)
            .join(' ') || undefined
        }
        aria-invalid={mensajeError ? true : undefined}
        onChange={(e) => {
          validarYAgregar(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        className={[
          'dropzone',
          dragging ? 'dropzone--active' : '',
          files.length > 0 && !mensajeError ? 'dropzone--has-files' : '',
          mensajeError ? 'dropzone--error' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={abrirSelector}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            abrirSelector();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) {
            validarYAgregar(e.dataTransfer.files);
          }
        }}
        style={{
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        <div
          style={{
            display: 'inline-grid',
            placeItems: 'center',
            width: 40,
            height: 40,
            borderRadius: 'var(--radius-md)',
            background:
              files.length > 0 && !mensajeError
                ? 'var(--color-success-100)'
                : 'var(--color-primary-100)',
            color:
              files.length > 0 && !mensajeError
                ? 'var(--color-success-700)'
                : 'var(--color-primary-900)',
            marginBottom: 'var(--space-2)',
          }}
          aria-hidden="true"
        >
          {files.length > 0 && !mensajeError ? (
            <CheckCircleIcon size={20} />
          ) : (
            <UploadIcon size={20} />
          )}
        </div>
        <p style={{ margin: 0, fontWeight: 600, fontSize: 'var(--text-sm)' }}>
          {files.length > 0
            ? `${files.length} archivo(s) listo(s) · Pulse Enter o haga clic para reemplazar`
            : 'Arrastre el archivo aquí o pulse Enter / haga clic para examinar'}
        </p>
        <p className="muted xs" style={{ margin: 'var(--space-1) 0 0' }}>
          Máximo {maxFiles} archivo(s) · Límite {formatBytes(maxFileSizeBytes)} por archivo
        </p>
      </div>

      {progressPercent !== null ? (
        <div
          role="progressbar"
          aria-label="Progreso de carga"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          style={{
            height: 8,
            background: 'var(--color-surface-alt)',
            borderRadius: 'var(--radius-pill)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${Math.min(100, Math.max(0, progressPercent))}%`,
              height: '100%',
              background: 'var(--color-primary-700)',
              transition: 'width 150ms ease',
            }}
          />
        </div>
      ) : null}

      {files.length > 0 ? (
        <ul aria-label="Archivos seleccionados" className="dropzone__list">
          {files.map((file, idx) => (
            <li key={`${file.name}-${file.size}-${idx}`} className="dropzone__item">
              <span className="row small" style={{ gap: 'var(--space-2)' }}>
                <FileTextIcon size={16} />
                <span>
                  <strong>{file.name}</strong> ({formatBytes(file.size)})
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => eliminarArchivo(idx)}
                aria-label={`Quitar archivo ${file.name}`}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {mensajeError ? (
        <p id={`${inputId}-error`} role="alert" className="field__error">
          {mensajeError}
        </p>
      ) : null}
    </div>
  );
}
