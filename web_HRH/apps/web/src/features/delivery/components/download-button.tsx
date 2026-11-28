import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { DownloadIcon } from '../../../shared/ui/icons';

export interface DownloadButtonProps {
  label: string;
  requestDownload: (
    signal?: AbortSignal,
  ) => Promise<{ downloadUrl: string; fileName: string; expiresInSeconds: number }>;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
}

export function DownloadButton({
  label,
  requestDownload,
  disabled = false,
  variant = 'primary',
  size = 'sm',
}: DownloadButtonProps): React.JSX.Element {
  const controllerRef = useRef<AbortController | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const handleCancel = (): void => {
    controllerRef.current?.abort();
  };

  const handleDownload = async (): Promise<void> => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setError(null);
    setStatusMessage(null);
    setProgressPercent(null);
    setDownloading(true);

    try {
      const { downloadUrl, fileName } = await requestDownload(controller.signal);
      const response = await fetch(downloadUrl, { signal: controller.signal });
      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('El enlace temporal expiró o ya no es válido. Intente nuevamente.');
        }
        if (response.status === 404) {
          throw new Error('El archivo físico no se encuentra disponible en almacenamiento.');
        }
        throw new Error(`No se pudo descargar el archivo (HTTP ${response.status}).`);
      }

      const contentLengthHeader = response.headers.get('content-length');
      const totalBytes =
        contentLengthHeader && /^\d+$/.test(contentLengthHeader)
          ? Number(contentLengthHeader)
          : null;

      let blob: Blob;
      if (response.body) {
        const reader = response.body.getReader();
        const chunks: BlobPart[] = [];
        let receivedBytes = 0;

        if (totalBytes !== null && totalBytes > 0) {
          setProgressPercent(0);
        }

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.byteLength;
            if (totalBytes !== null && totalBytes > 0) {
              setProgressPercent(Math.min(100, Math.round((receivedBytes / totalBytes) * 100)));
            }
          }
        }
        blob = new Blob(chunks, {
          type: response.headers.get('content-type') ?? 'application/octet-stream',
        });
      } else {
        blob = await response.blob();
        if (totalBytes !== null && totalBytes > 0) {
          setProgressPercent(100);
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setStatusMessage(`Descarga completada: ${fileName}`);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage('Descarga cancelada.');
        return;
      }
      if (err instanceof ApiError) {
        if (err.status === 403) {
          setError('Acceso denegado: el resultado no está autorizado o el permiso fue revocado.');
        } else if (err.status === 404) {
          setError('El archivo solicitado no existe o no está disponible.');
        } else {
          setError(err.message);
        }
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Error inesperado al descargar el archivo.');
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
      setDownloading(false);
    }
  };

  return (
    <div className="stack stack--tight">
      <div className="row" style={{ gap: 'var(--space-2)' }}>
        <Button
          type="button"
          variant={variant}
          size={size}
          disabled={disabled}
          loading={downloading}
          onClick={() => void handleDownload()}
        >
          <DownloadIcon size={15} />
          <span>{label}</span>
        </Button>

        {downloading ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCancel}
            aria-label={`Cancelar ${label}`}
          >
            Cancelar descarga
          </Button>
        ) : null}
      </div>

      {downloading ? (
        <div className="stack stack--tight">
          <div
            role="progressbar"
            aria-label={`Progreso de ${label}`}
            aria-valuemin={0}
            aria-valuemax={100}
            {...(progressPercent !== null
              ? { 'aria-valuenow': progressPercent, 'aria-valuetext': `${progressPercent}%` }
              : { 'aria-valuetext': 'Descargando archivo (tamaño indeterminado)…' })}
            style={{
              height: 6,
              width: 180,
              background: 'var(--color-surface-alt)',
              borderRadius: 'var(--radius-pill)',
              overflow: 'hidden',
            }}
          >
            <div
              className={progressPercent === null ? 'skeleton' : undefined}
              style={{
                width: progressPercent !== null ? `${progressPercent}%` : '100%',
                height: '100%',
                background: progressPercent !== null ? 'var(--color-primary-700)' : undefined,
                transition: 'width 120ms ease',
              }}
            />
          </div>
          <span className="xs muted" aria-live="polite">
            {progressPercent !== null ? `Descargando: ${progressPercent}%` : 'Descargando…'}
          </span>
        </div>
      ) : null}

      {statusMessage ? (
        <p role="status" className="xs muted" style={{ margin: 0 }}>
          {statusMessage}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="field__error" style={{ margin: 0 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
