import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../shared/ui/button';
import { AlertCircleIcon, RefreshIcon } from '../../../shared/ui/icons';

export interface DiagnosticCanvasViewerProps {
  imageUrl: string;
  fileName: string;
  expiresInSeconds?: number;
  onRenewUrl?: () => void;
  renewing?: boolean;
}

export function DiagnosticCanvasViewer({
  imageUrl,
  fileName,
  expiresInSeconds,
  onRenewUrl,
  renewing = false,
}: DiagnosticCanvasViewerProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [inverted, setInverted] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadState('loading');
    setRendered(false);
    setNaturalSize(null);
    imageRef.current = null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      imageRef.current = img;
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      setLoadState('ready');
    };
    img.onerror = () => {
      if (!active) return;
      imageRef.current = null;
      setNaturalSize(null);
      setLoadState('error');
    };
    img.src = imageUrl;

    return () => {
      active = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [imageUrl]);

  useEffect(() => {
    if (loadState !== 'ready') return undefined;
    const raf = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const img = imageRef.current;
      if (!canvas || !img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const baseScale = Math.max(
        1,
        Math.min(320 / img.naturalWidth, 240 / img.naturalHeight),
      );
      const width = Math.max(1, Math.round(img.naturalWidth * baseScale * zoom));
      const height = Math.max(1, Math.round(img.naturalHeight * baseScale * zoom));

      canvas.width = width;
      canvas.height = height;

      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.filter = inverted ? 'invert(1)' : 'none';
      ctx.drawImage(img, 0, 0, width, height);
      ctx.restore();
      setRendered(true);
    });

    return () => cancelAnimationFrame(raf);
  }, [loadState, zoom, inverted]);

  const zoomIn = (): void => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
  const zoomOut = (): void => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
  const toggleInvert = (): void => setInverted((v) => !v);
  const resetView = (): void => {
    setZoom(1);
    setInverted(false);
  };

  return (
    <div
      className="stack"
      tabIndex={0}
      role="region"
      aria-label={`Visor de imagen diagnóstica ${fileName}`}
      onKeyDown={(e) => {
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          zoomIn();
        } else if (e.key === '-') {
          e.preventDefault();
          zoomOut();
        } else if (e.key === 'i' || e.key === 'I') {
          e.preventDefault();
          toggleInvert();
        } else if (e.key === '0') {
          e.preventDefault();
          resetView();
        }
      }}
    >
      <div
        className="row row--between"
        role="toolbar"
        aria-label="Controles del visor de imagen diagnóstica"
      >
        <div className="row" style={{ gap: 'var(--space-2)' }}>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={zoomOut}
            disabled={zoom <= 1 || loadState !== 'ready'}
          >
            Alejar (−)
          </Button>
          <span className="badge mono" aria-live="polite">
            Zoom: {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={zoomIn}
            disabled={zoom >= 3 || loadState !== 'ready'}
          >
            Acercar (+)
          </Button>
          <Button
            type="button"
            size="sm"
            variant={inverted ? 'primary' : 'secondary'}
            aria-pressed={inverted}
            disabled={loadState !== 'ready'}
            onClick={toggleInvert}
          >
            Invertir contraste
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={loadState !== 'ready' || (zoom === 1 && !inverted)}
            onClick={resetView}
          >
            Restablecer (0)
          </Button>
        </div>

        {onRenewUrl ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={renewing}
            onClick={onRenewUrl}
          >
            <RefreshIcon size={14} />
            <span>Renovar enlace</span>
          </Button>
        ) : null}
      </div>

      {expiresInSeconds ? (
        <p className="xs muted" style={{ margin: 0 }}>
          Atajos de teclado: +, -, I (invertir contraste), 0 (restablecer vista).
        </p>
      ) : null}

      {loadState === 'error' ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div className="stack stack--tight">
            <span>
              No se pudo cargar la imagen. El acceso temporal puede haber expirado o el archivo no
              está disponible.
            </span>
            {onRenewUrl ? (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  loading={renewing}
                  onClick={onRenewUrl}
                >
                  Solicitar nuevo enlace temporal
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="canvas-stage" style={{ maxHeight: 460 }}>
          {loadState === 'loading' ? (
            <p style={{ color: '#e2e8f0', margin: 'var(--space-4) 0' }}>
              Cargando imagen diagnóstica…
            </p>
          ) : null}
          <canvas
            ref={canvasRef}
            aria-label={`Lienzo de imagen diagnóstica ${fileName}`}
            data-rendered={rendered ? 'true' : 'false'}
            data-natural-width={naturalSize?.width ?? ''}
            data-natural-height={naturalSize?.height ?? ''}
            data-zoom={String(zoom)}
            style={{
              display: loadState === 'ready' ? 'block' : 'none',
              maxWidth: zoom === 1 ? '100%' : 'none',
              height: 'auto',
            }}
          />
        </div>
      )}
    </div>
  );
}
