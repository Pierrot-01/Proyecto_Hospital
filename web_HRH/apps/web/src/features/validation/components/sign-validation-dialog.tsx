import { useEffect, useState } from 'react';
import type { DiagnosticResultItem } from '@hhrh/contracts';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { AlertCircleIcon, InfoIcon, ShieldCheckIcon } from '../../../shared/ui/icons';

export interface SignValidationDialogProps {
  study: DiagnosticResultItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  loading?: boolean;
  error?: string | null;
}

export function SignValidationDialog({
  study,
  open,
  onOpenChange,
  onConfirm,
  loading = false,
  error = null,
}: SignValidationDialogProps): React.JSX.Element {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmed(false);
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Confirmar aprobación y firma médica"
      description={
        study
          ? `${study.examName} (${study.examCode}) · Versión revisada v${study.version}`
          : undefined
      }
    >
      <div className="alert alert--info">
        <InfoIcon size={18} />
        <div>
          Al aprobar se estampará su firma digital institucional (HMAC-SHA256 + código QR forense),
          el estudio quedará inmutable y será publicado para el paciente. Los valores fuera de rango
          clínico no impiden aprobar un informe conforme.
        </div>
      </div>

      <label className="checkbox-card" style={{ alignItems: 'flex-start', padding: 'var(--space-3)' }}>
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          disabled={loading}
          style={{ marginTop: 2 }}
        />
        <span className="small" style={{ fontWeight: 500 }}>
          Confirmo que revisé el informe PDF
          {study?.serviceType === 'IMAGENES' ? ' y las imágenes clave' : ''} de la versión v
          {study?.version ?? 1} y autorizo su publicación al paciente.
        </span>
      </label>

      {error ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>{error}</div>
        </div>
      ) : null}

      <div className="row row--end">
        <Button
          type="button"
          variant="primary"
          disabled={!confirmed}
          loading={loading}
          onClick={onConfirm}
        >
          <ShieldCheckIcon size={16} />
          <span>Aprobar y firmar resultado</span>
        </Button>
      </div>
    </Dialog>
  );
}
