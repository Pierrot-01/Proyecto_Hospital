import { useState } from 'react';
import type { PreviewValidationResponse } from '@hhrh/contracts';
import { Button } from '../../../shared/ui/button';
import { ExternalLinkIcon, RefreshIcon } from '../../../shared/ui/icons';

export interface RadiologySplitViewProps {
  preview: PreviewValidationResponse;
  onRefreshPreview?: () => void;
  refreshing?: boolean;
}

export function RadiologySplitView({
  preview,
  onRefreshPreview,
  refreshing = false,
}: RadiologySplitViewProps): React.JSX.Element {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [inverted, setInverted] = useState(false);

  const hasAssets = preview.assets.length > 0;
  const activeAsset = hasAssets ? (preview.assets[selectedIndex] ?? preview.assets[0]) : null;

  return (
    <div className={hasAssets ? 'split-view' : 'stack'}>
      {hasAssets && activeAsset ? (
        <section className="card stack" aria-label="Visor de imágenes diagnósticas">
          <div className="row row--between">
            <h3 style={{ margin: 0 }}>
              Placas clave ({selectedIndex + 1}/{preview.assets.length})
            </h3>
            <div className="row" role="toolbar" aria-label="Controles de imagen" style={{ gap: 'var(--space-2)' }}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                disabled={zoom <= 1}
              >
                Alejar (−)
              </Button>
              <span className="badge mono" aria-live="polite">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                disabled={zoom >= 3}
              >
                Acercar (+)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={inverted ? 'primary' : 'secondary'}
                aria-pressed={inverted}
                onClick={() => setInverted((v) => !v)}
              >
                Invertir contraste
              </Button>
            </div>
          </div>

          <div className="canvas-stage" style={{ maxHeight: 420 }}>
            <img
              src={activeAsset.previewUrl}
              alt={`Placa ${activeAsset.assetOrder}: ${activeAsset.fileName}`}
              style={{
                maxWidth: '100%',
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
                filter: inverted ? 'invert(1)' : 'none',
                transition: 'transform 120ms ease',
              }}
            />
          </div>

          {preview.assets.length > 1 ? (
            <div className="tab-bar" role="tablist" aria-label="Seleccionar placa">
              {preview.assets.map((asset, idx) => (
                <button
                  key={asset.assetId}
                  type="button"
                  role="tab"
                  className="tab-btn"
                  aria-selected={idx === selectedIndex}
                  onClick={() => {
                    setSelectedIndex(idx);
                    setZoom(1);
                  }}
                >
                  Placa {asset.assetOrder}
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="card stack" aria-label="Previsualización de informe PDF">
        <div className="row row--between" style={{ alignItems: 'flex-start' }}>
          <div>
            <h3 style={{ margin: 0 }}>{preview.examName}</h3>
            <p className="xs muted" style={{ margin: '4px 0 0' }}>
              {preview.reportFileName} · Código <span className="mono">{preview.examCode}</span> ·
              Versión v{preview.version} · Enlace temporal ({preview.expiresInSeconds} s)
            </p>
          </div>
          <div className="row" style={{ gap: 'var(--space-2)' }}>
            {onRefreshPreview ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={refreshing}
                onClick={onRefreshPreview}
              >
                <RefreshIcon size={14} />
                <span>Renovar enlace</span>
              </Button>
            ) : null}
            <a
              href={preview.reportPreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--secondary btn--sm"
            >
              <ExternalLinkIcon size={14} />
              <span>Abrir PDF en pestaña</span>
            </a>
          </div>
        </div>

        <p className="xs muted mono" style={{ margin: 0, wordBreak: 'break-all' }}>
          SHA-256: {preview.reportHashSha256}
        </p>

        <iframe
          title={`Vista previa del informe ${preview.reportFileName}`}
          src={preview.reportPreviewUrl}
          style={{
            width: '100%',
            minHeight: 420,
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            background: '#ffffff',
          }}
        />
      </section>
    </div>
  );
}
